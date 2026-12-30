"""Trusted base-branch workflow. Never checks out or runs pull request code."""
import base64
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
from urllib.request import Request, urlopen

from rules import CATALOG, addition

ROOT = "https://api.github.com/repos/" + os.getenv("GITHUB_REPOSITORY", "")
EVENT = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text()) if "GITHUB_EVENT_PATH" in os.environ else {}
RUN = EVENT.get("workflow_run", {})
LINKS = RUN.get("pull_requests", [])
PR = LINKS[0] if len(LINKS) == 1 else {}
HEAD = PR.get("head", {}).get("sha")
BASE = PR.get("base", {}).get("sha")
NUMBER = PR.get("number")
PULL = f"/pulls/{NUMBER}"


def github(path, data=None, method=None):
    req = Request(ROOT + path, method=method, headers={
        "Authorization": "Bearer " + os.environ["GH_TOKEN"],
        "Accept": "application/vnd.github+json", "Content-Type": "application/json"},
        data=json.dumps(data).encode() if data is not None else None)
    with urlopen(req, timeout=20) as res:
        return json.load(res)


def invoke(action, **args):
    payload = dict(action=action, number=NUMBER, sha=HEAD, **args)
    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp, "input.json")
        dst = Path(tmp, "response.json")
        src.write_text(json.dumps(payload))
        env = {k: v for k, v in os.environ.items() if k.startswith("AWS_") or k == "PATH"}
        env["AWS_MAX_ATTEMPTS"] = "1"
        result = subprocess.run(["aws", "lambda", "invoke", "--function-name",
                                 os.environ["DELIVERY_FUNCTION"], "--cli-read-timeout", "180",
                                 "--payload", "fileb://" + str(src), str(dst)], env=env,
                                capture_output=True, timeout=195)
        if result.returncode or "FunctionError" in json.loads(result.stdout):
            raise RuntimeError("Delivery service unavailable")
        return json.loads(dst.read_text())


def current(*, skip_outdated=False):
    pr = github(PULL)
    if (pr["state"] != "open" or pr["head"]["sha"] != HEAD or pr["base"]["sha"] != BASE
            or pr["base"]["ref"] != "main" or pr["draft"]):
        if skip_outdated:
            return None
        raise ValueError("Stale or draft pull request")
    return pr


def linked_issue(pr):
    branch = re.fullmatch(r"[a-z]+/([1-9][0-9]*)-[a-z0-9-]+", pr["head"]["ref"])
    body = re.sub(r"<!--.*?-->", "", pr.get("body") or "", flags=re.S).strip()
    parts = re.split(r"^## (Change|Verification|Risk and rollback)[ \t]*\r?$", body, flags=re.M)
    if not branch or parts[0].strip() != f"Closes #{branch[1]}":
        raise ValueError("Start the PR with Closes #123 matching the branch issue.")
    if parts[1::2] != ["Change", "Verification", "Risk and rollback"] or not all(p.strip() for p in parts[2::2]):
        raise ValueError("Complete the change, verification and risk sections of the PR template.")
    if re.search(r"(?i)\b(?:close[sd]?|fix(?:es|ed)?|resolve[sd]?)\s+\S*#[0-9]+", "\n".join(parts[2::2])):
        raise ValueError("Link only one closing issue per PR.")
    issue = github("/issues/" + branch[1])
    if issue["number"] != int(branch[1]) or issue["state"] != "open" or "pull_request" in issue:
        raise ValueError("Link an open issue from this repository, not a pull request.")
    return issue["number"]


def eligible(pr, files):
    return (pr["user"]["id"] == int(os.environ["PUBLISHER_ID"])
            and pr["head"]["repo"]["id"] == pr["base"]["repo"]["id"]
            and re.fullmatch(r"feature/[1-9][0-9]*-campaign-[a-z0-9-]+", pr["head"]["ref"])
            and pr["changed_files"] == len(files) == 1
            and files[0]["filename"] == CATALOG and files[0]["status"] == "modified"
            and files[0]["changes"] <= 8)


def contents(ref):
    data = github(f"/contents/{CATALOG}?ref={ref}")
    if data["type"] != "file" or data.get("target") or data["size"] > 8192:
        raise ValueError("Unexpected catalog")
    return base64.b64decode(data["content"]).decode()


def existing_review():
    marker = f"<!-- verified-review:{HEAD}:{BASE}:"
    for item in github(PULL + "/reviews?per_page=100"):
        if (item["user"]["login"] == "github-actions[bot]" and item["commit_id"] == HEAD
                and item["state"] == "COMMENTED" and item["body"].startswith(marker)):
            return item["body"][len(marker):].split(" ", 1)[0]


def inspect():
    if not NUMBER or HEAD != RUN["head_sha"] or BASE != os.environ["GITHUB_SHA"]:
        return
    pr = current(skip_outdated=True)
    if not pr:
        return
    files = github(PULL + "/files?per_page=100")
    result = existing_review()
    if result is None:
        patches = [{"filename": f["filename"], "patch": f.get("patch", "")} for f in files]
        complete = (len(files) == pr["changed_files"] and all(p["patch"] for p in patches)
                    and len(json.dumps(patches)) <= 85000)
        report = invoke("review", files=patches, policy=Path("REVIEW.md").read_text()) if complete else {}
        comments = report["comments"] if complete else []
        if not isinstance(comments, list):
            raise ValueError("Incomplete review")
        result = ("partial" if not complete else "findings" if comments else "clear")
        label = {"partial": "Coverage incomplete. Manual review required.",
                 "findings": f"{len(comments)} verified finding(s). See inline feedback.",
                 "clear": "No verified regressions in this diff."}[result]
        current()
        github(PULL + "/reviews", {"commit_id": HEAD, "event": "COMMENT", "comments": comments,
              "body": f"<!-- verified-review:{HEAD}:{BASE}:{result} -->\n**Independent review** · `{HEAD[:8]}`\n\n{label}\n\nAdvisory only."})
    if RUN["conclusion"] != "success":
        invoke("status", state="stopped")
        return
    allowed = result == "clear" and eligible(pr, files) and addition(contents(BASE), contents(HEAD))
    current()
    invoke("status", state="checking" if allowed else result)
    if allowed:
        with open(os.environ["GITHUB_OUTPUT"], "a") as out:
            print("eligible=yes", file=out)


def check_build():
    runs = github(f"/actions/workflows/ci.yml/runs?event=pull_request&head_sha={HEAD}")["workflow_runs"]
    if not runs or runs[0]["id"] != RUN["id"] or runs[0]["status"] != "completed":
        raise RuntimeError("Build superseded or incomplete")
    run = runs[0]
    if run["conclusion"] != "success" or run["head_sha"] != HEAD or not any(
        p["number"] == NUMBER and p["head"]["sha"] == HEAD and p["base"]["sha"] == BASE
        for p in run["pull_requests"]
    ):
        raise RuntimeError("Build failed or base changed")
    jobs = github(f"/actions/runs/{run['id']}/jobs")["jobs"]
    if not any(j["name"] == "Lint, test and build" and j["conclusion"] == "success" for j in jobs):
        raise RuntimeError("Missing required job")


def ship():
    check_build()
    pr = current()
    files = github(PULL + "/files?per_page=100")
    reviews = github(PULL + "/reviews?per_page=100")
    if (not eligible(pr, files) or existing_review() != "clear" or pr.get("mergeable_state") != "clean"
            or len(reviews) >= 100 or any(r["state"] == "CHANGES_REQUESTED" for r in reviews)
            or pr["requested_reviewers"] or pr["requested_teams"] or pr["labels"]):
        raise ValueError("Needs human review")
    old, new = contents(BASE), contents(HEAD)
    if not addition(old, new) or github("/commits/main")["sha"] != BASE:
        raise ValueError("Unexpected base or payload")
    number = linked_issue(current())
    merged = github(PULL + "/merge", {"sha": HEAD, "merge_method": "squash",
                    "commit_title": f"feat(campaigns): add tracking preset (#{number})",
                    "commit_message": ""}, "PUT")
    main = github("/commits/main")
    if (not merged["merged"] or main["sha"] != merged["sha"] or contents(merged["sha"]) != new
            or main["commit"]["tree"]["sha"] != github("/commits/" + HEAD)["commit"]["tree"]["sha"]):
        raise RuntimeError("Merge not verified")
    if not invoke("publish", old=old, new=new, commit=merged["sha"])["healthy"]:
        raise RuntimeError("Release verification failed")
    return merged["sha"]


if __name__ == "__main__":
    if sys.argv[1] == "issue":
        print("Verified open issue", linked_issue(EVENT["pull_request"]))
        sys.exit(0)
    try:
        if sys.argv[1] == "ship":
            revision = ship()
            with open(os.environ["GITHUB_OUTPUT"], "a") as out:
                print("commit=" + revision, file=out)
        else:
            inspect()
    except Exception as error:
        print("Delivery stopped safely:", type(error).__name__, getattr(error, "code", ""))
        try:
            invoke("status", state="stopped")
        except Exception:
            print("Notification unavailable")
        sys.exit(1)
