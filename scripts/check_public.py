"""Block deployment inputs and common credential formats before publication."""
import re
import subprocess
import sys

PRIVATE = re.compile(
    r"(?:^|/)(?:\.env(?:\..*)?|.*\.(?:pem|key|p12|tfplan|tfvars|tfbackend|tfstate)(?:\..*)?|\.terraform/.*)$",
    re.IGNORECASE,
)
VALUE = re.compile(
    rb"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY|(?:AKIA|ASIA)[A-Z0-9]{16}"
    rb"|gh[pousr]_[a-zA-Z0-9]{24,}|github_pat_[a-zA-Z0-9_]{32,}|xox[bpars]-[A-Za-z0-9-]{18,}"
    rb"|arn:aws[a-z-]*:[\w-]+:[a-z0-9-]*:\d{12}:|https://[a-z0-9-]+\.execute-api\."
    rb"|https://[a-z0-9-]+\.slack\.com/archives/|https://[a-z0-9-]+\.atlassian\.net/"
    rb"|(?i:(?:client_secret|api_key|password|aws_secret_access_key)[\x22']?\s*[:=]\s*[\x22']?[A-Za-z0-9+/_-]{16,})"
)


def rejected(name, content):
    template = name.endswith((".env.example", ".tfvars.example", ".tfbackend.example"))
    return bool((PRIVATE.search(name) and not template) or VALUE.search(content))


def scan(revision_range=None):
    # Check the index before committing, then each introduced file version before pushing.
    files = subprocess.check_output(["git", "ls-files", "-z"]).decode().split("\0")
    for name in filter(None, files):
        if rejected(name, subprocess.check_output(["git", "show", ":" + name])):
            yield "index", name
    if revision_range:
        commits = subprocess.check_output(
            ["git", "rev-list", "--end-of-options", revision_range, "--"], text=True
        )
        for commit in commits.splitlines():
            changed = subprocess.check_output([
                "git", "diff-tree", "--root", "-m", "-r", "--no-commit-id", "--no-renames",
                "--name-only", "--diff-filter=AMT", "-z", commit,
            ]).decode().split("\0")
            for name in filter(None, changed):
                if rejected(name, subprocess.check_output(["git", "show", commit + ":" + name])):
                    yield commit[:8], name


if __name__ == "__main__":
    findings = list(scan(*sys.argv[1:]))
    for revision, path in findings:
        print(f"Check private configuration in {revision} {path!r}")
    sys.exit(bool(findings))
