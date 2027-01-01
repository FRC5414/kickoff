#!/usr/bin/env python3
"""Copy validated game packs into site/packs/ and rebuild site/packs/index.json.

Run:  python3 -I kit/sync_packs.py
A year is included when packs/<year>.json passes kit/validate.py.
A year that has packs/<year>.rules.json but no packs/<year>.json yet gets a
placeholder, so rule search works while the pack is still being written.
Also copies kit/worksheet.json to site/worksheet.json.
"""
import json, os, re, subprocess, sys

KIT = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(KIT)
SRC = os.path.join(ROOT, "packs")
SITE = os.path.join(ROOT, "site")
OUT = os.path.join(SITE, "packs")
DASHES = re.compile("\\s*[\u2014\u2015]\\s*")


def clean(value):
    """Rules text is copied from the manual; swap long dashes for commas."""
    if isinstance(value, str):
        return DASHES.sub(", ", value)
    if isinstance(value, list):
        return [clean(v) for v in value]
    if isinstance(value, dict):
        return {k: clean(v) for k, v in value.items()}
    return value


def load(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def dump(path, data):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))


def placeholder(year):
    return {"schema": 1, "year": year, "game": "pack coming soon", "pending": True, "lite": True,
            "summary": "The study pack for this game is still being written. You can search the manual "
                       "and start the worksheet now.",
            "scoring": []}


def main():
    os.makedirs(OUT, exist_ok=True)
    years = sorted(int(m.group(1)) for n in os.listdir(SRC) if (m := re.fullmatch(r"(\d{4})\.json", n)))
    for year in years:
        src = os.path.join(SRC, f"{year}.json")
        res = subprocess.run([sys.executable, "-I", os.path.join(KIT, "validate.py"), src],
                             capture_output=True, text=True)
        if res.returncode != 0:
            lines = [l for l in (res.stdout + res.stderr).splitlines() if l.strip()]
            print(f"SKIP {year}: did not validate (any earlier copy is kept). " + " | ".join(lines[-4:]))
            continue
        dump(os.path.join(OUT, f"{year}.json"), load(src))
        rules = os.path.join(SRC, f"{year}.rules.json")
        if os.path.exists(rules):
            try:
                dump(os.path.join(OUT, f"{year}.rules.json"), clean(load(rules)))
            except ValueError as e:
                print(f"WARN {year}: rules file is not valid JSON yet ({e})")
        print(f"OK   {year}")

    for name in sorted(os.listdir(SRC)):
        m = re.fullmatch(r"(\d{4})\.rules\.json", name)
        if not m or int(m.group(1)) in years:
            continue
        year = int(m.group(1))
        dump(os.path.join(OUT, f"{year}.json"), placeholder(year))
        dump(os.path.join(OUT, name), clean(load(os.path.join(SRC, name))))
        print(f"OK   {year} (rules only, pack not written yet)")

    index = []
    for name in sorted(os.listdir(OUT), reverse=True):
        m = re.fullmatch(r"(\d{4})\.json", name)
        if not m:
            continue
        pack = load(os.path.join(OUT, name))
        key = m.group(1)
        entry = {"year": pack["year"], "key": key, "game": pack["game"], "lite": bool(pack.get("lite")),
                 "hasRules": os.path.exists(os.path.join(OUT, f"{key}.rules.json"))}
        if pack.get("pending"):
            entry["pending"] = True
        index.append(entry)
    index.sort(key=lambda e: e["year"], reverse=True)
    dump(os.path.join(OUT, "index.json"), index)

    dump(os.path.join(SITE, "worksheet.json"), load(os.path.join(KIT, "worksheet.json")))


main()
