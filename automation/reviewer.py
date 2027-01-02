"""Broker local OpenCodeReview requests through the existing delivery function."""
from http.server import BaseHTTPRequestHandler
import json
import os
from pathlib import Path
import re
import secrets
import subprocess

import replay

HIDDEN = re.compile(
    r"(?i)-----BEGIN [A-Z ]*PRIVATE KEY|(?:AKIA|ASIA)[A-Z0-9]{16}|gh[pousr]_[A-Za-z0-9]{20,}"
    r"|github_pat_[\w]{20,}|xox[baprs]-[\w-]{12,}|arn:aws|(?<!\d)\d{12}(?!\d)"
    r"|[\w.+-]+@[\w.-]+\.[a-z]{2,}|https?://[^\s'\x22<>]+"
    r"|(?:password|secret|api_key|token)\s*[:=]\s*['\x22][A-Za-z0-9+_=-]{8,}"
)


def stop_reason(error):
    if isinstance(error, replay.Incomplete) and str(error) in (
        "budget: input", "budget: output", "request size", "model or request limit",
        "response: truncated", "usage", "response", "tool failure", "coverage", "incomplete report",
    ):
        return str(error)
    return "request or report failed"


class Messages(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        server = self.server
        server.calls += 1
        bridge = server.bridge
        try:
            length = int(self.headers["Content-Length"])
            replay.require(length <= 52000, "request size")
            replay.require(self.path == "/v1/messages" and getattr(server, "ready", False)
                           and self.headers["Authorization"] == "Bearer " + bridge.key
                           and not getattr(server, "failed", False) and length > 0, "request")
            response = bridge.send(json.loads(self.rfile.read(length)))
            data = json.dumps(response).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(data)
        except Exception as error:
            if not bridge.failure:
                bridge.failure = stop_reason(error)
            server.failed = True
            self.send_error(400)


def redact(item):
    if isinstance(item, dict):
        replay.require(item.get("cache_control", {}).get("ttl", "5m") == "5m", "cache duration")
        for key, value in item.items():
            if key in ("content", "text") and isinstance(value, str):
                item[key] = HIDDEN.sub("[redacted]", value)
            else:
                redact(value)
    elif isinstance(item, list):
        for value in item:
            redact(value)


def history(message):
    # Cache breakpoints move between turns. Keep every other field for comparison.
    content = message["content"]
    if not isinstance(content, list):
        return message
    return dict(message, content=[{k: v for k, v in block.items() if k != "cache_control"} for block in content])


class Bridge:
    handler = Messages
    model = "jp.anthropic.claude-opus-5-5"

    def __init__(self, files, invoke):
        self.invoke = invoke
        self.files = {f["filename"] for f in files}
        self.key = secrets.token_hex(24)
        self.spent = self.calls = 0
        self.previous = None
        self.failure = None
        rules = json.loads(replay.RULE)
        rules["rules"][0]["rule"] = (Path(__file__).resolve().parents[1] / "REVIEW.md").read_text()
        self.rule = json.dumps(rules).encode()

    def send(self, request):
        replay.require(request["model"] == self.model and self.calls < 8, "model or request limit")
        tools = {"submit_review_groups", "task_done", "code_comment", "code_search",
                 "file_read", "file_read_diff", "file_find"}
        replay.require(all(tool["name"] in tools for tool in request["tools"]), "unknown tool")
        for message in request["messages"]:
            if message["role"] == "user":
                redact(message)
        request["max_tokens"] = min(request["max_tokens"], 4096)
        # Price the entire prefix as a cache miss. Reserve new bytes and overhead separately.
        settings = {k: v for k, v in request.items() if k not in ("messages", "max_tokens")}
        messages = [history(m) for m in request["messages"]]
        estimate = len(json.dumps(request))
        if self.previous:
            previous, prefix, measured = self.previous
            if settings == previous and prefix and messages[:len(prefix)] == prefix:
                estimate = measured + len(json.dumps(request["messages"][len(prefix):]))
        inputs = (estimate + 4096) * 5500
        available = (400_000_000 - self.spent - inputs) // 22000
        # Leave room for reasoning and tool calls unless the client requested less.
        replay.require(available >= min(request["max_tokens"], 1024) > 0,
                       "budget: input" if available < 0 else "budget: output")
        request["max_tokens"] = min(request["max_tokens"], available)
        reserve = inputs + request["max_tokens"] * 22000
        self.calls += 1
        result = self.invoke("ocr", request=request)
        usage = result["usage"]
        tokens = [usage["input_tokens"], usage["output_tokens"],
                  usage.get("cache_read_input_tokens", 0), usage.get("cache_creation_input_tokens", 0)]
        replay.require(all(type(t) is int and t >= 0 for t in tokens), "usage")
        cost = sum(t * rate for t, rate in zip(tokens, (4400, 22000, 220, 5500)))
        self.spent += cost
        replay.require(result["stop_reason"] != "max_tokens", "response: truncated")
        replay.require(0 < cost <= reserve and tokens[1] <= request["max_tokens"]
                       and result["stop_reason"] in ("end_turn", "tool_use"), "response")
        input_tokens = tokens[0] + tokens[2] + tokens[3]
        measured = input_tokens and "cache_read_input_tokens" in usage and "cache_creation_input_tokens" in usage
        # Reuse output tokens only if the exact reply comes back as part of the prefix.
        if result.get("content"):
            messages.append(history({"role": "assistant", "content": result["content"]}))
            input_tokens += tokens[1]
        self.previous = (settings, messages, input_tokens) if measured else None
        return result


def review(files, base, head, invoke):
    bridge = Bridge(files, invoke)
    with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as summary:
        print("### OpenCodeReview · Claude Opus 5.5 · Japan", file=summary)
        try:
            replay.require(not any(HIDDEN.search(f) for f in bridge.files), "private path")
            cli = Path(os.environ["RUNNER_TEMP"]) / "ocr"
            comments = replay.replay(cli, (base, head), {}, live=bridge)
        except (OSError, subprocess.SubprocessError, ValueError, TypeError, KeyError, replay.Incomplete) as error:
            message = f"Incomplete review. Reason: {bridge.failure or stop_reason(error)}."
            print(message, file=summary)
            print(message)
            return "partial"
        finally:
            print(f"{bridge.calls} requests, estimated usage reported USD {bridge.spent / 1e9:.4f}", file=summary)
        for item in comments:
            reason = item["content"].strip()
            if HIDDEN.search(reason) or re.search(r"[^ -~]|[<>@!\[\]$`]|://|[\w-]{35}", reason):
                reason = "Details withheld. Inspect this file manually."
            index = next(i for i, f in enumerate(files, 1) if f["filename"] == item["path"])
            print(f"- File {index}, line {item['start_line']} · {reason}", file=summary)
    return "findings" if comments else "clear"
