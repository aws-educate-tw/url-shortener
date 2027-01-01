"""Seed the preset catalog from a reviewed commit without replacing a live object."""
import os
import subprocess
import tempfile
import time
from pathlib import Path
from urllib.request import urlopen

KEY = "campaigns/presets.json"


def main():
    bucket = os.environ["FRONTEND_BUCKET"]
    origin = os.environ["FRONTEND_ORIGIN"].rstrip("/")
    if not origin.startswith("https://"):
        raise ValueError("HTTPS frontend required")
    revision = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
    print("Campaign presets at", revision)
    data = subprocess.check_output(["git", "show", revision + ":src/frontend/public/" + KEY])
    with tempfile.TemporaryDirectory() as folder:
        source = Path(folder) / "presets.json"
        source.write_bytes(data)
        args = ["aws", "s3api", "put-object", "--bucket", bucket, "--key", KEY,
                "--body", str(source), "--content-type", "application/json",
                "--cache-control", "no-cache, max-age=0", "--if-none-match", "*"]
        res = subprocess.run(args, capture_output=True)
        if res.returncode and b"PreconditionFailed" not in res.stderr:
            raise RuntimeError("Upload failed for " + KEY)
    for seconds in (1, 3, 8):
        time.sleep(seconds)
        with urlopen(origin + "/" + KEY, timeout=12) as response:
            if response.headers.get_content_type() == "application/json" and response.read(len(data) + 1) == data:
                print("Verified", KEY)
                return
    raise ValueError("Live object differs from the reviewed version: " + KEY)


if __name__ == "__main__":
    main()
