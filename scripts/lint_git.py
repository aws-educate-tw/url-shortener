import re
import subprocess
import sys

BRANCH = re.compile(
    r"(feature|bugfix|hotfix|refactor|docs|test|chore|ci|build|perf|style|revert)/"
    r"SCRUM-[1-9][0-9]*-[a-z0-9]+(?:-[a-z0-9]+)*"
)
SUBJECT = re.compile(
    r"(?:feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)"
    r"\([a-zA-Z0-9._/-]+\)!?: \S(?:.*\S)? \(SCRUM-[1-9][0-9]*\)"
)


def lint(branch, revision_range):
    failed = False
    # GitHub sets head_ref only for pull requests.
    if branch and not BRANCH.fullmatch(branch):
        print(f"Invalid branch {branch!r}. Example: bugfix/SCRUM-345-email-upload")
        failed = True

    log = subprocess.check_output(
        ["git", "log", "--no-merges", "--format=%h %s", revision_range, "--"], text=True
    )
    for line in log.splitlines():
        sha, _, subject = line.partition(" ")
        if not SUBJECT.fullmatch(subject):
            print(f"Invalid subject at {sha}. Expected type(scope): description (SCRUM-123)")
            failed = True
    return failed


if __name__ == "__main__":
    sys.exit(lint(*sys.argv[1:]))
