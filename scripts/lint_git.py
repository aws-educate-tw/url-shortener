import re
import subprocess
import sys

BRANCH = re.compile(
    r"(feature|bugfix|hotfix|refactor|docs|test|chore|ci|build|perf|style|revert)/"
    r"(?P<issue>[1-9][0-9]*)-[a-z0-9]+(?:-[a-z0-9]+)*"
)
SUBJECT = re.compile(
    r"(?:feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)"
    r"\([a-zA-Z0-9._/-]+\)!?: \S(?:.*\S)? \(#(?P<issue>[1-9][0-9]*)\)"
)


def lint(branch, revision_range):
    failed = False
    work = BRANCH.fullmatch(branch)
    if branch and not work:
        print("Expected a team branch such as bugfix/123-email-upload")
        failed = True

    log = subprocess.check_output(
        ["git", "log", "--no-merges", "--format=%h %s", revision_range, "--"], text=True
    )
    for line in log.splitlines():
        sha, _, subject = line.partition(" ")
        commit = SUBJECT.fullmatch(subject)
        if not commit or (work and commit["issue"] != work["issue"]):
            print(f"Expected type(scope): description (#123) matching the branch issue at {sha}")
            failed = True
    return failed


if __name__ == "__main__":
    sys.exit(lint(*sys.argv[1:]))
