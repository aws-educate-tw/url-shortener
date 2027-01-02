"""Run pinned OpenCodeReview on isolated Git trees. The command line always uses a fixture."""
import argparse
import hashlib
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import threading


VERSION = "v1.15.7"
CHECKSUMS = {
    "b616440853109fb83891aa9c671aa671e75ba6642b7522903eaeacdc7968f6e0",  # Linux arm64
    "d801d1dedf2193e8653ec9611310373dc264dfd023580d3bf4de9cb7027d4309",  # Linux amd64
    "e626798710c17f2da66acfc51c81c7f84410e704ce752301bcad38f59120aa96",  # macOS arm64
}
PAIRS = {
    "4": ("a871f97ea264a1bdd491e99363098dd665242924", "b60747a5b5e5ee0f698681a945103c1891ea3287"),
    "12": ("3202a7636fde16293166606fc19617e8220394b5", "de68bbacf2bc66c4a3c0194da354798d3a172450"),
    "17": ("ebadc8d98031f94e08807357ee16b40cd80199fb", "b9828e4a1a5b9a6b9f7b8751adf7013558a6757d"),
    "22": ("0bf795e5d0837c500865d077628b7b9f539fd084", "bbbaba479446c54ba457b04f3ea05e18d75f1274"),
    "23": ("991b7f6c0ff68b8dd8d8dd4ed9f8ffaaa47fbe69", "212ed02d233c190a96cc12c1f8f49631519c5ce3"),
    "25": ("8d8a6557399c4daf4e4053fa8ccfb2087e96125d", "124e77212c343ba5c464508ff005fdd5d81f0e73"),
    "28": ("8432282def22917fb8fd3cda41845ad3e47c7be3", "fb4a6ab26737374e4fbd44628f40fa6caa1efef0"),
    "31": ("099cd02a68c5005e1faf7cc51f1113b7e3d0ea23", "d6459e9e113e68783cfb7201ae941aa12167b72c"),
    "33": ("f4b3c3b182ccaf50dc48493d1b323dbce19de395", "f3c3378eb067389ef335219cfea348be678bcb37"),
    "39": ("f7f741224366cbc34b3b92ea9508024fb2453958", "e1e024301fc1e03d659cfdc040503f2d18138527"),
}
RULE = json.dumps({
    "include": ["**/*", "*"],
    "rules": [{"path": "**/*", "merge_system_rule": True,
               "rule": "Report reproducible regressions. Explain the trigger and effect."}],
}).encode()
BUDGET = 200_000
ENV = {"PATH": os.defpath, "GIT_CONFIG_NOSYSTEM": "1", "GIT_CONFIG_GLOBAL": os.devnull,
       "GIT_NO_REPLACE_OBJECTS": "1", "CI": "true"}


class Incomplete(Exception):
    pass


def require(condition, reason):
    if not condition:
        raise Incomplete(reason)


def git(*args, cwd=".", data=None):
    return subprocess.check_output(
        ["git", "-c", "user.name=Replay", "-c", "user.email=replay@example.org", *args],
        cwd=cwd, env=ENV, input=data, stderr=subprocess.DEVNULL, timeout=30,
    )


def snapshot(repo, base, head):
    files = set(git("diff", "--no-renames", "--name-only", "-z", base, head).decode().split("\0")[:-1])
    controls = {"AGENTS.md", "REVIEW.md", ".gitignore", ".gitattributes", ".gitmodules", ".mcp.json",
                ".opencodereview"}
    require(files and all(controls.isdisjoint(Path(f).parts) for f in files), "empty or policy change")
    for rev in (base, head):
        for entry in git("ls-tree", "-rz", rev).split(b"\0")[:-1]:
            require(entry.startswith(b"100") and b".opencodereview" not in entry, "unsafe tree")

    # Transfer only tree objects and blobs. The source commits and refs stay behind.
    trees = git("rev-parse", base + "^{tree}", head + "^{tree}")
    old, new = trees.decode().splitlines()
    git("init", "-q", "--template=", repo)
    git("index-pack", "--stdin", cwd=repo, data=git("pack-objects", "--stdout", "--revs", data=trees))
    parent = git("commit-tree", old, "-m", "base", cwd=repo).strip()
    candidate = git("commit-tree", new, "-p", parent, "-m", "candidate", cwd=repo).strip()
    git("checkout", "-q", "--detach", candidate, cwd=repo)
    return files


class Fixture(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        request = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        self.server.calls += 1
        tool, args = "task_done", {"state": "DONE"}
        if request["tools"][0]["name"] == "submit_review_groups":
            tool = "submit_review_groups"
            indices = list(range(self.server.count))
            args = {"groups": [{"label": "fixture", "files": indices[i:i + 5]}
                               for i in range(0, len(indices), 5)]}
        reply = {"type": "message", "role": "assistant", "model": "fixture", "id": "msg_fixture",
                 "content": [{"type": "tool_use", "name": tool, "id": "toolu_fixture", "input": args}],
                 "stop_reason": "tool_use", "usage": {"input_tokens": 10, "output_tokens": 2}}
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(reply).encode())


def check_preview(preview, files):
    selected = [item["path"] for item in preview["files"] if item["will_review"] is True]
    missing = files - set(selected)
    require(not missing, "preview missed " + ", ".join(sorted(missing)))
    require(len(selected) == len(files) == len(preview["files"]) == preview["total_files"]
            and preview["reviewable_count"] == len(files) and preview["excluded_count"] == 0,
            "preview mismatch")


def check_report(report, files):
    summary, coverage = report["summary"], report["manifest"]["coverage"]
    require(report["status"] == "complete", "incomplete report")
    require(not summary.get("budget_exceeded") and type(summary["total_tokens"]) is int
            and 0 < summary["total_tokens"] <= BUDGET, "token limit")
    require(summary["files_reviewed"] == len(files)
            and all(coverage[k] == [] for k in ("failed", "excluded", "waived", "reused")), "coverage")
    for key in ("selected", "completed"):
        rows = coverage[key]
        require(len(rows) == len(files) and {row["path"] for row in rows} == files, key + " mismatch")
    calls = report["tool_calls"]
    require(calls["failure"] == 0 and calls["failure_by_tool"] == {}
            and not calls.get("failure_details"), "tool failure")
    comments = report["comments"]
    require(isinstance(comments, list) and len(comments) == summary["comments"]
            and all(c["path"] in files and type(c["start_line"]) is int and c["start_line"] > 0
                    and isinstance(c["content"], str) and c["content"].strip() for c in comments),
            "invalid findings")
    return {"findings": len(comments), "fixture_tokens": summary["total_tokens"]}


def replay(cli, pair, result, *, live=None):
    require(hashlib.sha256(cli.read_bytes()).hexdigest() in CHECKSUMS, "checksum")
    handler = live.handler if live else Fixture
    with tempfile.TemporaryDirectory(dir="/tmp" if live else None) as tmp, HTTPServer(("127.0.0.1", 0), handler) as server:
        repo, rule = Path(tmp) / "source", Path(tmp) / "rule.json"
        rule.write_bytes(live.rule if live else RULE)
        files = snapshot(repo, *pair)
        if live:
            require(files == live.files, "GitHub and Git disagree")
            server.bridge = live
        result["files"] = sorted(files)
        server.count, server.calls = len(files), 0
        env = dict(ENV, HOME=tmp, OCR_HOME=tmp)
        provider = {"url": f"http://127.0.0.1:{server.server_port}/v1/messages", "protocol": "anthropic",
                    "model": "fixture", "api_key": "offline", "timeout_sec": 3, "max_retries": 0}
        command = [cli]
        if live:
            provider.update(model=live.model, api_key=live.key, timeout_sec=200)
            binary = shutil.copy(cli, Path(tmp) / "ocr")
            command = ["sudo", "-n", "-u", "nobody", "--", "env", "-i", "-C", str(repo),
                       *(f"{k}={v}" for k, v in env.items()), binary]
        config = {"provider": "local", "custom_providers": {"local": provider}}
        (Path(tmp) / "config.json").write_text(json.dumps(config))

        def run(*args):
            return subprocess.check_output([*command, *args], cwd=None if live else repo, env=env,
                                           stderr=subprocess.DEVNULL, timeout=600 if live else 75)

        args = ["review", "--from", "HEAD^", "--to", "HEAD", "--format", "json", "--audience", "agent",
                "--rule", rule, "--effort", "low", "--timeout", "9" if live else "1", "--max-tokens-budget", str(BUDGET),
                "--concurrency", "1"]
        if live:
            # Keep all findings. The optional model filter can discard comments.
            args.append("--no-filter")
            subprocess.run(["sudo", "-n", "chown", "-R", "nobody", tmp], check=True, env=ENV)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            check_preview(json.loads(run(*args, "--preview")), files)
            require(server.calls == 0, "unexpected preview request")
            server.ready = True
            try:
                report = json.loads(run(*args))
            except subprocess.CalledProcessError as error:
                summary = json.loads(error.output)["summary"]
                require(not summary.get("budget_exceeded"), "token limit")
                raise
            require(server.calls > 0 and not getattr(server, "failed", False), "model unavailable")
            result.update(check_report(report, files), status="complete")
            return report["comments"]
        finally:
            server.shutdown()
            if live:
                subprocess.run(["sudo", "-n", "chown", "-Rh", str(os.getuid()), tmp], check=True, env=ENV)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("number", choices=PAIRS)
    parser.add_argument("cli", type=Path)
    args = parser.parse_args()
    pair = PAIRS[args.number]
    result = dict(mode="offline", version=VERSION, base=pair[0], head=pair[1], status="incomplete",
                  rule_sha256=hashlib.sha256(RULE).hexdigest(), inference_usd=0)
    try:
        replay(args.cli.resolve(), pair, result)
    except Incomplete as error:
        result["reason"] = str(error)
    except subprocess.TimeoutExpired:
        result["reason"] = "timeout"
    except (OSError, subprocess.CalledProcessError):
        result["reason"] = "command failed"
    except (ValueError, KeyError, TypeError, AttributeError):
        result["reason"] = "invalid report"
    print(json.dumps(result, sort_keys=True))
    return result["status"] != "complete"


if __name__ == "__main__":
    raise SystemExit(main())
