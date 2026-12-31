"""Review public patches as data. There are no model tools or repository credentials."""
import os
import re

HIDDEN = re.compile(
    r"(?i)-----BEGIN [A-Z ]*PRIVATE KEY|(?:AKIA|ASIA)[A-Z0-9]{16}|gh[pousr]_[A-Za-z0-9]{20,}"
    r"|github_pat_[\w]{20,}|xox[baprs]-[\w-]{12,}|arn:aws|(?<!\d)\d{12}(?!\d)"
    r"|[\w.+-]+@[\w.-]+\.[a-z]{2,}|https?://[^\s'\x22<>]+"
    r"|(?:password|secret|api_key|token)\s*[:=]\s*['\x22][A-Za-z0-9+_=-]{8,}"
)


def review(files, policy, invoke):
    # This import exists only in the read-only job, from a pinned checkout.
    from shared.delivery import review as shared

    patches = [{"file": f["filename"], "patch": HIDDEN.sub("[redacted]", f["patch"])} for f in files]
    if any(HIDDEN.search(f["file"]) for f in patches):
        return "partial"
    request = shared.build_request(patches, HIDDEN.sub("[redacted]", policy))
    rows = shared.check(invoke("review", request=request), patches)
    with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as summary:
        print("### Claude Opus 5.5 · Japan", file=summary)
        for index, row in enumerate(rows, 1):
            reason = row["reason"]
            if HIDDEN.search(reason) or re.search(r"[^ -~]|[<>@!\[\]$`]|://|[\w-]{35}", reason):
                reason = "Details withheld. Inspect this file manually."
            print(f"- File {index} · **{row['status']}** · {reason}", file=summary)
    return "clear" if all(row["status"] == "pass" for row in rows) else "findings"
