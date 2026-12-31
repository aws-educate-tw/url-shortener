"""Publish an English source release for an already verified main revision."""
import os
import re
import subprocess

from flow import github
from rules import CATALOG

TAG = re.compile(r"v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)")
INITIAL = """The first source release of URL Shortener includes custom aliases, expiry,
redirects, click analytics and a browser-based campaign link builder.

The campaign builder preserves unrelated query parameters and fragments. The project
includes a serverless deployment guide and automated checks for contributions.

Dashboard link loading remains a known limitation tracked in #8."""


def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()


def next_tag(previous, commits):
    major, minor, patch = map(int, TAG.fullmatch(previous).groups())
    bump = 0
    for message in commits:
        subject = re.match(r"([a-z]+)(?:\([^)]+\))?(!)?: ", message)
        if not subject:
            raise ValueError("Expected a Conventional Commit on main")
        if subject[2] or re.search(r"^BREAKING[ -]CHANGE: \S", message, re.M):
            bump = 3
        elif subject[1] == "feat":
            bump = max(bump, 2)
        elif subject[1] in ("fix", "perf", "revert"):
            bump = max(bump, 1)
        elif subject[1] not in ("build", "chore", "ci", "docs", "refactor", "style", "test"):
            raise ValueError("Unknown change type on main")
    if bump == 3:
        return f"v{major + 1}.0.0"
    if bump == 2:
        return f"v{major}.{minor + 1}.0"
    if bump == 1:
        return f"v{major}.{minor}.{patch + 1}"
    return None


def publish():
    revision = git("rev-parse", "HEAD")
    if github("/commits/main")["sha"] != revision:
        print("Superseded by a newer main commit.")
        return

    releases = github("/releases?per_page=100")
    published = {r["tag_name"] for r in releases if not r["draft"] and not r["prerelease"]}
    tags = [v for v in git("tag", "--sort=-version:refname", "--list", "v*").splitlines() if TAG.fullmatch(v)]
    pending = []
    previous = None
    for version in tags:
        if version in published:
            previous = version
            break
        pending.append(version)
    if published and not previous:
        raise ValueError("Published version missing from checkout")
    tag, notes = "v0.1.0", INITIAL
    if previous:
        base = git("rev-parse", previous + "^{commit}")
        if git("merge-base", previous, revision) != base:
            raise ValueError("Previous release is outside the current history")
        if base == revision:
            print(previous, "already published.")
            return previous
        # A failed preset deployment can leave its merge in Git. A later build must
        # not silently include that change. Only the verified last addition may differ.
        baseline = "HEAD^" if os.getenv("VERIFIED_PRESET") == revision else "HEAD"
        if git("diff", "--name-only", previous, baseline, "--", CATALOG):
            raise ValueError("Reconcile the campaign catalog before releasing")
        history = git("log", "--no-merges", "--format=%B", "-z", previous + "..HEAD")
        tag = next_tag(previous, history.strip("\0").split("\0") if history else [])
        if not tag:
            print("No release needed.")
            return
        repo = os.environ["GITHUB_REPOSITORY"]
        notes = f"[Changes since {previous}](https://github.com/{repo}/compare/{previous}...{tag})"

    if pending and pending != [tag]:
        raise ValueError("Unpublished version tag needs maintainer review")
    if tag not in tags:
        github("/git/refs", {"ref": "refs/tags/" + tag, "sha": revision})
    if github("/git/ref/tags/" + tag)["object"]["sha"] != revision:
        raise ValueError("Refusing to reuse a tag on another commit")
    release = github("/releases", {
        "tag_name": tag, "target_commitish": revision, "name": "URL Shortener " + tag,
        "body": notes + "\n\nThis version identifies the source code. Deployment is tracked separately.",
    })
    if release["draft"] or release["tag_name"] != tag or github("/git/ref/tags/" + tag)["object"]["sha"] != revision:
        raise RuntimeError("Release could not be verified")
    print("Published", release["html_url"])
    return tag


if __name__ == "__main__":
    version = publish()
    if version and os.getenv("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a") as out:
            print("version=" + version, file=out)
