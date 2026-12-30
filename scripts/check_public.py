"""Block deployment inputs and common credential formats before publication."""
import re
import subprocess
import sys

PRIVATE = re.compile(r"(?:^|/)(?:\.env(?:\..*)?|.*\.(?:pem|key|tfplan|tfvars|tfbackend|tfstate)(?:\.json)?|\.terraform/.*)$")
VALUE = re.compile(
    rb"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY|(?:AKIA|ASIA)[A-Z0-9]{16}"
    rb"|gh[pousr]_[a-zA-Z0-9]{24,}|github_pat_[a-zA-Z0-9_]{32,}|xox[bpars]-[A-Za-z0-9-]{18,}"
    rb"|arn:aws[a-z-]*:[\w-]+:[a-z0-9-]*:\d{12}:|https://[a-z0-9-]+\.execute-api\."
    rb"|https://[a-z0-9-]+\.slack\.com/archives/|https://[a-z0-9-]+\.atlassian\.net/"
)


def main():
    rejected = []
    for name in subprocess.check_output(["git", "ls-files", "-z"]).decode().split("\0"):
        if not name:
            continue
        if (PRIVATE.search(name) and not name.endswith(".example")) or VALUE.search(subprocess.check_output(["git", "show", ":" + name])):
            rejected.append(name)
    for name in rejected:
        print("Check private configuration in", name)
    return bool(rejected)


if __name__ == "__main__":
    sys.exit(main())
