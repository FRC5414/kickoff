# Game pack schema (version 1)

One JSON file per game: `packs/<year>.json`. The Kickoff Hub page renders it; nothing else is hand-edited.
Every factual claim carries `rules`: a list of rule numbers, section numbers, table or figure labels
exactly as the manual prints them (`"G407"`, `"R103"`, `"6.5.2"`, `"Table 6-2"`, `"Figure 5-8"`).
A claim you could not ground in the manual text gets `"rules": []` and `"confidence": "low"`.
Units: inches, pounds, seconds, feet per second unless a field name says otherwise. Use `null` for unknown, never a guess.
No em dashes anywhere in any string.

```jsonc
{
  "schema": 1,
  "year": 2026,
  "game": "REBUILT",
  "manualVersion": "string printed on the manual (version/date/team update), or null",
  "sourceUrl": "where the PDF came from",
  "generatedAt": "ISO date",
  "lite": false,                      // true = past-game summary pack: worksheet, quiz, rules search may be empty

  "summary": "3 to 5 plain sentences a rookie can follow: what robots do, how you win.",

  "match": {
    "totalSeconds": 160,
    "scoringSeconds": 90,             // optional: teleop seconds a robot can actually score, when less than teleop
    "periods": [ { "name": "AUTO", "seconds": 20, "notes": "", "rules": ["6.4"] } ]
  },

  "gamePieces": [ {
    "name": "FUEL", "shape": "ball", "dimensions": "5.91 in diameter", "weightLb": 0.5,
    "totalAvailable": 504, "preload": "up to 8 per robot",
    "startLocations": [ { "where": "each DEPOT", "count": 24 } ],
    "possessionLimit": "none stated" , "notes": "", "rules": ["5.10", "G403"]
  } ],

  // One row per distinct way to earn match points. Split by period when the value differs.
  "scoring": [ {
    "id": "fuel-teleop",              // kebab-case, stable, unique
    "action": "FUEL scored in the active HUB",
    "period": "auto | teleop | endgame | any",
    "points": 1,
    "per": "game piece | robot | alliance | match",
    "repeatable": true,
    "cap": null,                      // max count per alliance per match if the rules or field limit it, else null
    "capGroup": null,                 // optional: rows that share one cap carry the same string
    "usesGamePiece": "FUEL",          // or null
    "notes": "conditions, timing windows, diminishing returns",
    "rules": ["Table 6-2"]
  } ],

  "rankingPoints": [ { "name": "ENERGIZED", "value": 1, "condition": "100 or more FUEL points", "threshold": 100,
                       "thresholdUnit": "fuel points",
                       "thresholdsByEvent": { "districtChampionship": 240, "championship": 360 },   // optional
                       "notes": "", "rules": ["Table 6-3"] } ],
  "bonuses": [ { "name": "", "effect": "what it changes", "rules": [] } ],   // optional: cooperation bonuses and similar
  "tiebreakers": ["ordered list of ranking sort criteria"],
  "playoffNotes": "anything that differs in playoffs, or null",

  "penalties": {
    "types": [ { "name": "MINOR FOUL", "points": 5, "notes": "credited to opponent" } ],   // points null for cards
    "common": [ { "rule": "G418", "summary": "pin longer than 3 s", "penalty": "MINOR FOUL, escalates" } ],
    "zoneBased": [ { "rule": "", "summary": "", "penalty": "" } ],
    "humanPlayer": [ { "rule": "", "summary": "", "penalty": "" } ],
    "yellowCard": ["what earns one"], "redCard": ["what earns one"],
    "cardEffects": "what cards do and when they reset",
    "disqualification": ["causes"], "replay": "what causes a replay and what does not"
  },

  "robotRules": {
    "weightLb": 115, "perimeterIn": 110, "startHeightIn": 30, "maxHeightIn": 30,
    "extensionIn": 12, "extensionNotes": "one direction at a time, where and when allowed",
    "bumpers": "height zone, corner coverage, changes from last year",
    "motors": "limits or 'no limit on count; legal list in R501'",
    "other": [ { "rule": "R106", "summary": "" } ],
    "rules": ["R101", "R102", "R103", "R104"]
  },

  "field": {
    "lengthIn": 651.2, "widthIn": 317.7,
    "zones": [ { "name": "ALLIANCE ZONE", "description": "", "restrictions": "", "rules": ["5.3"] } ],
    "elements": [ { "name": "HUB", "description": "",
                    "keyDimensions": [ { "what": "opening height above carpet", "valueIn": 72, "rules": ["5.4"] } ] } ],
    "aprilTags": "count, size, family, where",
    "discrepancies": ["places where the manual, figures, or drawings disagree or round; empty list if none found"],
    // Side-view shapes for the sketcher, origin at carpet level, x along field length from an alliance wall.
    // Only include shapes whose dimensions you can cite. kinds: rect {x,y,w,h}, circle {x,y,r}, line {x1,y1,x2,y2}, target {x,y,w,h}
    // Optional on any shape, used by the "Shots and reach" tab (see "Profile target fields" below):
    // "open": "top" | "side", "acrossIn": number, "standoffIn": number, "use": "launch" | "place" | "climb" | "load",
    // "group": "HUB" (the field element this shape is part of), "rim": {x1,y1,x2,y2} for a tilted opening
    "profile": [ { "kind": "rect", "label": "HUB front wall", "x": 158.6, "y": 0, "w": 2.65, "h": 72, "approx": true, "rules": ["5.4"] },
                 { "kind": "target", "label": "HUB opening", "x": 161.25, "y": 71, "w": 41.7, "h": 1, "open": "top", "acrossIn": 41.7, "use": "launch", "rules": ["5.4"] } ]
  },

  // One entry per worksheet question id in kit/worksheet.json. Answer the question as asked, in plain language,
  // 1 to 5 sentences or a short list. "verify" tells a student what to go look at to confirm it.
  "worksheet": [ { "id": "pieces-1", "answer": "", "rules": ["5.10.1"], "confidence": "high | medium | low", "verify": "" } ],

  // 25 to 40 multiple-choice questions. Wrong choices must be plausible misreadings, not jokes.
  // Mix: 40% scoring and match flow, 30% game rules and penalties, 30% robot construction.
  "quiz": [ { "q": "", "choices": ["", "", "", ""], "answer": 0, "explanation": "", "rule": "G407", "difficulty": "easy | medium | hard" } ],

  // Things a robot can be built to do. These are the columns of the "which robot does what" matrix.
  "capabilities": [ {
    "id": "ground-intake", "name": "Ground intake for FUEL",
    "subsystem": "drivetrain | intake | hopper | scoring | endgame | structure | other",
    "enables": ["fuel-teleop"],       // scoring ids this capability is needed for
    "difficulty": 3,                  // 1 (kitbot level) to 5 (world class only)
    "notes": "why it matters, what it costs"
  } ],

  // Whole-robot concepts, from simplest to do-everything. Always include: a kitbot-level robot,
  // a minimum viable robot (MVR: fastest thing that scores and can run autos, need not be fully legal or good),
  // one or two mid-tier focused robots, and the do-everything robot.
  "archetypes": [ {
    "id": "mvr", "name": "", "description": "", "capabilities": ["ground-intake"],
    "estPointsPerMatch": { "low": 20, "high": 45 }, "buildDifficulty": 2,
    "strengths": "", "weaknesses": "", "rpPotential": "which ranking points it can earn alone",
    "assumptions": "the arithmetic behind the point range"
  } ],

  // First-pass cycle estimates so the calculator opens with numbers instead of blanks. State assumptions.
  "cycleModel": [ {
    "scoringId": "fuel-teleop", "travelFeetPerCycle": 30,
    "cycleSeconds": { "elite": 6, "good": 9, "basic": 14 },
    "piecesPerCycle": { "elite": 8, "good": 5, "basic": 3 },
    "successRate": { "elite": 0.9, "good": 0.75, "basic": 0.6 },
    "assumptions": ""
  } ],

  "similarGames": [ { "year": 2022, "game": "RAPID REACT", "why": "", "lessons": "", "fromMemory": true } ],

  // What is worth simulating or prototyping in week one, most valuable first.
  "simulate": [ { "what": "", "why": "", "how": "tool or method", "inputs": ["numbers needed from the manual"] } ],

  "gotchas": [ { "rule": "G410", "summary": "easy-to-miss rule with real consequences" } ],
  "openQuestions": [ { "question": "ambiguity worth a Q&A post or a watch on team updates", "rules": [] } ],

  // Past games only (omit for a new game). From memory is allowed here but must say so.
  "retrospective": {
    "whatWon": "", "typicalEliteCycles": "", "mvpBot": "what a simple effective robot looked like",
    "kitbotEverybot": "what the kitbot and Everybot did that year", "surprises": "",
    "fromMemory": true
  }
}
```

## Profile target fields

All seven are optional. Leave a field out when the manual does not support it (do not write null or a guess).

| Field | Value | Meaning |
|-------|-------|---------|
| `open` | `"top"` or `"side"` | For a target a piece is launched or dropped into. `top`: the piece falls in through the top edge of the box. `side`: it flies in through a vertical face. |
| `acrossIn` | number | Width of the opening across the field (into the page of the side view), for left and right aim tolerance. |
| `standoffIn` | number | For a target where a piece is placed: horizontal distance from the outside of the robot's bumper, at the closest position it can physically and legally reach, to the target point. Positive: the mechanism reaches that far forward past the bumper. Negative: the point is back on the robot's side of the face the bumper touches. |
| `use` | `"launch"`, `"place"`, `"climb"` or `"load"` | What a robot does at this shape. |
| `rim` | `{ "x1", "y1", "x2", "y2" }` | For an opening that is neither level nor upright, such as a hood: the two edges of the opening in the side view. A piece scores by passing between them. When present it replaces `open` for judging shots; the box is still used for drawing. |
| `rimLabels` | two short strings | Names for the two rim edges, in the same order, used in miss messages. |
| `group` | string | The field element this shape belongs to, in the manual's capitals, for example `"HUB"`. Every shape of one element carries the same group. A side view cannot tell where a shape sits across the field, so a shot at a target is only blocked by solid shapes in the target's own group. When left out, the first capitalised word in the label is used. |

- A launch target drawn as a box: `x`, `y` is the lower left corner. For `top` the opening is the top edge
  (height `y + h`) from `x` to `x + w`. For `side` the opening is the vertical span from `y` to `y + h` at the
  face the piece arrives at. So a rim 72 in high is a box whose top is 72, not one that starts at 72.
- Solid shapes (`rect`, `circle`, `line`) block shots, so never draw one across an opening. A goal where a piece
  passes through a front opening and then reaches a second opening behind it is solid rects around the front
  opening plus a `side` target for the back opening.
- The height a robot has to reach is read as: the top of a `place` box, the middle of a `load` box, the center
  of a circle, the higher end of a line.

Rules search text lives in a separate file, `packs/<year>.rules.json`, produced by `kit/extract_rules.py`
(deterministic, no model): `[ { "id": "G407", "title": "", "section": "7.4", "page": 61, "text": "" } ]`.
