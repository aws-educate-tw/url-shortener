"""Validate the only production payload allowed through unattended delivery."""
import json
import re

CATALOG = "src/frontend/public/campaigns/presets.json"


def unique_keys(items):
    if len(dict(items)) != len(items):
        raise ValueError("Repeated key")
    return dict(items)


def catalog(raw):
    if len(raw) > 8192:
        raise ValueError("Oversize catalog")
    rows = json.loads(raw, object_pairs_hook=unique_keys)
    if not isinstance(rows, list) or not 1 <= len(rows) <= 24:
        raise ValueError("Expected 1 to 24 presets")
    names = set()
    for row in rows:
        if not isinstance(row, dict) or set(row) != {"name", "source", "medium"}:
            raise ValueError("Unknown preset field")
        if not all(isinstance(v, str) for v in row.values()):
            raise ValueError("Expected strings")
        if not re.fullmatch(r"[A-Za-z][A-Za-z0-9 -]{0,31}", row["name"]):
            raise ValueError("Invalid display name")
        for key in ("source", "medium"):
            if not re.fullmatch(r"[a-z][a-z0-9_-]{0,31}", row[key]):
                raise ValueError("Invalid tracking value")
        name = row["name"].strip().casefold()
        if name in names:
            raise ValueError("Duplicate preset name")
        names.add(name)
    return rows


def addition(old, new):
    before, after = catalog(old), catalog(new)
    return after[:-1] == before and len(after) == len(before) + 1
