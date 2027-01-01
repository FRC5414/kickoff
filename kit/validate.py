#!/usr/bin/env python3
"""Validate a game pack against kit/SCHEMA.md. Usage: python3 -I kit/validate.py packs/2026.json"""
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
errs, warns = [], []


def need(obj, key, typ, where):
    if key not in obj:
        errs.append(f"{where}: missing '{key}'")
        return None
    v = obj[key]
    if v is not None and not isinstance(v, typ):
        errs.append(f"{where}.{key}: expected {typ}, got {type(v).__name__}")
        return None
    return v


def walk_strings(o, path=""):
    if isinstance(o, str):
        if "\u2014" in o:
            errs.append(f"{path}: contains an em dash")
    elif isinstance(o, dict):
        for k, v in o.items():
            walk_strings(v, f"{path}.{k}")
    elif isinstance(o, list):
        for i, v in enumerate(o):
            walk_strings(v, f"{path}[{i}]")


def main():
    p = json.load(open(sys.argv[1], encoding="utf-8"))
    lite = bool(p.get("lite"))
    for k, t in [("schema", int), ("year", int), ("game", str), ("summary", str), ("match", dict),
                 ("gamePieces", list), ("scoring", list), ("rankingPoints", list), ("penalties", dict),
                 ("robotRules", dict), ("field", dict), ("capabilities", list), ("archetypes", list),
                 ("cycleModel", list), ("similarGames", list), ("simulate", list), ("gotchas", list)]:
        need(p, k, t, "pack")
    if errs:
        return
    ids = set()
    for i, s in enumerate(p["scoring"]):
        w = f"scoring[{i}]"
        sid = need(s, "id", str, w)
        need(s, "action", str, w)
        need(s, "points", (int, float), w)
        if need(s, "period", str, w) not in ("auto", "teleop", "endgame", "any"):
            errs.append(f"{w}.period must be auto|teleop|endgame|any")
        if not s.get("rules"):
            warns.append(f"{w} ({sid}) has no rule citation")
        if sid in ids:
            errs.append(f"{w}: duplicate id {sid}")
        ids.add(sid)
    if not p["scoring"]:
        errs.append("scoring is empty")
    for i, r in enumerate(p["rankingPoints"]):
        need(r, "name", str, f"rankingPoints[{i}]")
        need(r, "condition", str, f"rankingPoints[{i}]")
    capids = set()
    for i, c in enumerate(p["capabilities"]):
        w = f"capabilities[{i}]"
        capids.add(need(c, "id", str, w))
        need(c, "name", str, w)
        d = need(c, "difficulty", int, w)
        if d is not None and not 1 <= d <= 5:
            errs.append(f"{w}.difficulty must be 1..5")
        for e in c.get("enables", []):
            if e not in ids:
                errs.append(f"{w}.enables: unknown scoring id '{e}'")
    for i, a in enumerate(p["archetypes"]):
        w = f"archetypes[{i}]"
        need(a, "id", str, w)
        need(a, "name", str, w)
        for c in a.get("capabilities", []):
            if c not in capids:
                errs.append(f"{w}.capabilities: unknown capability id '{c}'")
        e = need(a, "estPointsPerMatch", dict, w)
        if e and not ("low" in e and "high" in e):
            errs.append(f"{w}.estPointsPerMatch needs low and high")
    for i, c in enumerate(p["cycleModel"]):
        w = f"cycleModel[{i}]"
        if c.get("scoringId") not in ids:
            errs.append(f"{w}.scoringId: unknown scoring id '{c.get('scoringId')}'")
        for k in ("cycleSeconds", "piecesPerCycle", "successRate"):
            v = need(c, k, dict, w)
            if v and set(v) != {"elite", "good", "basic"}:
                errs.append(f"{w}.{k} needs elite, good, basic")
    for i, s in enumerate(p["field"].get("profile") or []):
        w = f"field.profile[{i}]"
        if not isinstance(s, dict):
            errs.append(f"{w}: expected an object")
            continue
        if "open" in s and s["open"] not in ("top", "side"):
            errs.append(f"{w}.open must be top|side")
        if "use" in s and s["use"] not in ("launch", "place", "climb", "load"):
            errs.append(f"{w}.use must be launch|place|climb|load")
        if "group" in s and (not isinstance(s["group"], str) or not s["group"].strip() or len(s["group"]) > 30):
            errs.append(f"{w}.group must be a short string")
        if "rim" in s:
            r = s["rim"]
            if not isinstance(r, dict) or any(isinstance(r.get(k), bool) or not isinstance(r.get(k), (int, float)) for k in ("x1", "y1", "x2", "y2")):
                errs.append(f"{w}.rim needs numbers x1, y1, x2, y2")
        if "rimLabels" in s and not (isinstance(s["rimLabels"], list) and len(s["rimLabels"]) == 2 and all(isinstance(x, str) for x in s["rimLabels"])):
            errs.append(f"{w}.rimLabels must be two strings")
        for k in ("acrossIn", "standoffIn"):
            if k in s and (isinstance(s[k], bool) or not isinstance(s[k], (int, float))):
                errs.append(f"{w}.{k} must be a number (leave the field out when unknown)")
        a = s.get("acrossIn")
        if isinstance(a, (int, float)) and a <= 0:
            errs.append(f"{w}.acrossIn must be more than 0")
    rr = p["robotRules"]
    for k in ("weightLb", "perimeterIn", "startHeightIn", "maxHeightIn", "extensionIn"):
        if k not in rr:
            errs.append(f"robotRules: missing '{k}' (use null if the manual has no such limit)")
    if not lite:
        ws = json.load(open(os.path.join(HERE, "worksheet.json"), encoding="utf-8"))
        want = [q["id"] for s in ws["sections"] for q in s["questions"]]
        got = [a.get("id") for a in p.get("worksheet", [])]
        for q in want:
            if got.count(q) != 1:
                errs.append(f"worksheet: id '{q}' appears {got.count(q)} times, expected 1")
        for g in got:
            if g not in want:
                errs.append(f"worksheet: unknown id '{g}'")
        for i, a in enumerate(p.get("worksheet", [])):
            if a.get("confidence") not in ("high", "medium", "low"):
                errs.append(f"worksheet[{i}].confidence must be high|medium|low")
            if not a.get("answer"):
                errs.append(f"worksheet[{i}] ({a.get('id')}) has an empty answer")
            if not a.get("rules") and a.get("confidence") == "high":
                warns.append(f"worksheet {a.get('id')}: high confidence with no rule citation")
        quiz = p.get("quiz", [])
        if not 25 <= len(quiz) <= 40:
            errs.append(f"quiz has {len(quiz)} questions, expected 25 to 40")
        for i, q in enumerate(quiz):
            ch = q.get("choices", [])
            if len(ch) != 4 or len(set(ch)) != 4:
                errs.append(f"quiz[{i}] needs 4 distinct choices")
            if not isinstance(q.get("answer"), int) or not 0 <= q["answer"] <= 3:
                errs.append(f"quiz[{i}].answer must be 0..3")
            if not q.get("rule"):
                errs.append(f"quiz[{i}] has no rule")
        names = [a["id"] for a in p["archetypes"]]
        if "mvr" not in names:
            errs.append("archetypes must include id 'mvr'")
    walk_strings(p, "pack")


main()
for w in warns:
    print("WARN ", w)
for e in errs:
    print("ERROR", e)
print(f"{len(errs)} errors, {len(warns)} warnings")
sys.exit(1 if errs else 0)
