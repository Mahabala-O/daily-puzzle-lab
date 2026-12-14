#!/usr/bin/env python3
"""Check every sourced number in the car spec data set against its pinned Wikipedia revision.

For each stat it fetches the cited revision's wikitext (cached under a local folder),
and fails if the quote is not an exact substring of that revision (after collapsing
whitespace) or if the recorded value does not appear in the quote.

Usage: python3 scripts/check_car_specs.py [data/car-specs/cars.json] [--cache DIR]
"""
import json
import os
import re
import sys
import time
import urllib.request

UA = "squint-car-data/0.1 (https://github.com/Mahabala-O/daily-puzzle-lab)"
STATS = {
    "power": {"hp", "bhp", "PS", "kW"},
    "torque": {"Nm", "lb-ft", "kgm"},
    "accel": {"0-60 mph", "0-100 km/h"},
    "topSpeed": {"km/h", "mph"},
    "curbWeight": {"kg", "lb"},
    "displacement": {"cc", "L", "cu in"},
    "cylinders": {"count"},
    "produced": {"units"},
    "priceNew": None,  # any ISO currency code
}


def norm(s):
    return re.sub(r"\s+", " ", s).strip()


def fetch(revid, cache):
    path = os.path.join(cache, f"{revid}.txt")
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            return f.read()
    url = f"https://en.wikipedia.org/w/index.php?oldid={revid}&action=raw"
    for wait in (0, 10, 30, 60):
        time.sleep(wait or 1)
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                text = r.read().decode("utf-8")
            os.makedirs(cache, exist_ok=True)
            with open(path, "w", encoding="utf-8") as f:
                f.write(text)
            return text
        except urllib.error.HTTPError as e:
            if e.code != 429:
                raise
    raise RuntimeError(f"rate limited fetching {revid}")


CYL_WORDS = {
    2: ["twin", "two-cylinder"], 3: ["three-cylinder", "straight-three", "inline-three"],
    4: ["four-cylinder", "straight-four", "inline-four", "flat-four"],
    5: ["five-cylinder", "straight-five", "inline-five"],
    6: ["six-cylinder", "straight-six", "inline-six", "flat-six"],
    8: ["eight-cylinder"], 10: ["ten-cylinder"], 12: ["twelve-cylinder", "flat-twelve"],
}


def number_forms(v):
    """Ways a number may be written in wikitext: 1300, 1,300, 1 300, 3.0, 3."""
    forms = set()
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    s = str(v)
    forms.add(s)
    if isinstance(v, int) and abs(v) >= 1000:
        forms.add(f"{v:,}")
        forms.add(f"{v:,}".replace(",", " "))
        forms.add(f"{v:,}".replace(",", "&nbsp;"))
        forms.add(f"{v:,}".replace(",", "."))
    if isinstance(v, float):
        forms.add(s.rstrip("0").rstrip("."))
    return forms


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    path = args[0] if args else "data/car-specs/cars.json"
    cache = "/tmp/car-spec-cache"
    if "--cache" in sys.argv:
        cache = sys.argv[sys.argv.index("--cache") + 1]
    with open(path, encoding="utf-8") as f:
        cars = json.load(f)

    problems, checked, ids = [], 0, set()
    for car in cars:
        cid = car.get("id")
        if not cid or cid in ids:
            problems.append(f"{cid}: missing or duplicate id")
        ids.add(cid)
        for key in ("make", "model", "variant"):
            if not car.get(key):
                problems.append(f"{cid}: missing {key}")
        for stat, entry in (car.get("stats") or {}).items():
            tag = f"{cid}.{stat}"
            if stat not in STATS:
                problems.append(f"{tag}: unknown stat")
                continue
            units = STATS[stat]
            if units is not None and entry.get("unit") not in units:
                problems.append(f"{tag}: unit {entry.get('unit')!r} not allowed")
            if units is None and not re.fullmatch(r"[A-Z]{3}", str(entry.get("unit"))):
                problems.append(f"{tag}: price unit must be an ISO currency code")
            value = entry.get("value")
            if not isinstance(value, (int, float)) or isinstance(value, bool):
                problems.append(f"{tag}: value is not a number")
                continue
            src = entry.get("source") or {}
            revid, quote = src.get("revid"), src.get("quote") or ""
            if not isinstance(revid, int) or not quote:
                problems.append(f"{tag}: source needs revid and quote")
                continue
            if f"oldid={revid}" not in (src.get("url") or ""):
                problems.append(f"{tag}: url does not pin oldid {revid}")
            text = fetch(revid, cache)
            checked += 1
            if norm(quote) not in norm(text):
                problems.append(f"{tag}: quote not found in revision {revid}: {quote[:80]!r}")
                continue
            if stat == "cylinders" and value == 0:
                continue
            forms = list(number_forms(value))
            if stat == "cylinders":
                forms += CYL_WORDS.get(int(value), [])
            if not any(f in quote.lower() if f.isalpha() or "-" in f else f in quote for f in forms):
                problems.append(f"{tag}: value {value} not present in quote {quote[:80]!r}")

    print(f"{len(cars)} cars, {checked} sourced stats checked, {len(problems)} problems")
    for p in problems:
        print(" -", p)
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
