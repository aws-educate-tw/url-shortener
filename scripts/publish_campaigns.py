"""Seed the campaign page once from a reviewed commit. Never replace a live object."""
import os
import subprocess
import tempfile
import time
from pathlib import Path
from urllib.request import urlopen

ASSETS = {
    "links.mjs": "text/javascript",
    "builder.mjs": "text/javascript",
    "campaigns.css": "text/css",
    "presets.json": "application/json",
    "index.html": "text/html",
}


def main():
    bucket = os.environ["FRONTEND_BUCKET"]
    origin = os.environ["FRONTEND_ORIGIN"].rstrip("/")
    if not origin.startswith("https://"):
        raise ValueError("HTTPS frontend required")
    revision = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
    print("Campaign assets at", revision)
    with tempfile.TemporaryDirectory() as folder:
        for name, mime in ASSETS.items():
            key = "campaigns/" + name
            data = subprocess.check_output(["git", "show", revision + ":src/frontend/public/" + key])
            source = Path(folder) / name
            source.write_bytes(data)
            args = ["aws", "s3api", "put-object", "--bucket", bucket, "--key", key,
                    "--body", str(source), "--content-type", mime,
                    "--cache-control", "no-cache, max-age=0", "--if-none-match", "*"]
            res = subprocess.run(args, capture_output=True)
            if res.returncode and b"PreconditionFailed" not in res.stderr:
                raise RuntimeError("Upload failed for " + name)
            for seconds in (1, 3, 8):
                time.sleep(seconds)
                with urlopen(origin + "/" + key, timeout=12) as response:
                    if response.headers.get_content_type() == mime and response.read(len(data) + 1) == data:
                        print("Verified", key)
                        break
            else:
                raise ValueError("Live object differs from the reviewed version: " + name)


if __name__ == "__main__":
    main()
