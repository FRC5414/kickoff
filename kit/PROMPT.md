# Kickoff pack: manual in, pack out

You are building a "game pack" for FRC Team 5414 Pearadox from an official FIRST Robotics Competition game manual.
The pack is read by about 60 students and their mentors on kickoff weekend. It is an answer key and a starting
point for analysis. Students still read the manual themselves, so every claim must point at the rule it came from
so they can check it. A wrong answer stated confidently is worse than "not stated in the manual".

## Inputs

- `MANUAL_TXT`: the manual as text (`pdftotext -layout`). `MANUAL_PDF`: the PDF, for figures and tables that
  did not survive text extraction (render a page with `pdftoppm -r 80 -f N -l N -png` and look at it).
- `FIELD_DRAWINGS` (if posted): the field drawing and field marking PDFs. Worksheet question `field-1` asks
  whether the manual and the drawings agree, so compare the key dimensions when you have them.
- `kit/SCHEMA.md`: the output format. `kit/worksheet.json`: the 60 worksheet questions to answer.
- The pack is published on a public website. Put nothing about this team or any person in it.
- Output: `packs/<year>.json`. Validate with `python3 -I kit/validate.py packs/<year>.json` until it passes.

## How to work

1. Read the manual text in order, in chunks, all the way through: Arena, Game Details, Game Rules (robots and
   humans), Robot Construction Rules, Tournament. Skim the rest (sponsors, awards, inspection process) for
   anything that changes what a robot may be or do. Do not rely on memory of this game. Memory of PAST
   games is allowed only in `similarGames` (set `fromMemory: true` on each entry). For a new game, leave
   `retrospective` out.
2. Take notes as you go with rule numbers. Build `scoring`, `rankingPoints`, `robotRules`, `field` and
   `penalties` first; everything else leans on them.
3. Tables often extract badly. For the scoring table, the ranking point table, and the robot dimension rules,
   render the PDF page and read the image to confirm every number.
4. For field dimensions, check the figure callouts against the prose, and add them up: zone depths should
   sum to the field length, element widths to the field width. Record disagreements, sums that do not
   close, and rounded values in `field.discrepancies`. Only put shapes in `field.profile` whose size you can
   cite; when the size is cited but the position along the field is inferred, set `approx: true`.
   For every scoring target, loading opening and every bar or rung a robot grabs, set `use`, and fill `open`
   and `acrossIn` (openings) or `standoffIn` (placing targets) wherever the manual or field drawings give the
   numbers. List the main scoring target first (the one robots use for most of the match), before
   secondary goals and anything used only in the endgame. For an opening that is tilted, give `rim`.
   Give every shape a `group`: the name of the field element it is part of, the same string on
   every shape of that element (the walls of a goal and its opening share one). See "Profile target
   fields" in `kit/SCHEMA.md`. Leave a field out rather than guess.
5. Answer every worksheet question. Keep answers short and plain. If the manual does not say, write
   "Not stated in the manual" and set confidence low. For judgment questions (strategy sections), reason
   from the scoring table and field layout, say it is an estimate, and show the arithmetic.
6. Write the quiz last, from your notes. Each question must have exactly one defensible answer and name its rule.
7. `capabilities`, `archetypes`, `cycleModel`, `simulate`: these are your analysis, not the manual's. Be concrete
   and conservative. Cycle times: assume a swerve drive at about 14 ft/s top speed. For a game where a robot
   carries one or two pieces, allow 1 to 1.5 s to acquire and 1 to 1.5 s to score for a good robot. For a game
   where robots carry many pieces at once, think in pieces per second in and out and hopper size instead.
   Put the arithmetic in `assumptions`. If scoring is only open for part of teleop (a goal that turns on and
   off, a shared resource), set `match.scoringSeconds` to the seconds a robot can actually score and say why.
   Archetypes must include a kitbot-level robot, an MVR (see schema), one or two focused mid-tier robots,
   and the do-everything robot.
8. `similarGames`: compare by mechanics (game piece shape, shoot versus place, climb type, field obstacles,
   protected zones), not by theme.
9. Style: plain language, defined terms in the manual's CAPS only where it helps look them up, no em dashes.

## Conventions

- `scoring.period`: use `endgame` for points judged at the end of the match (climbs, parking) even when the
  manual's table lists them under teleop. Use `any` when a value is the same in every period.
- `scoring.cap` is per alliance per match. When several rows share one limit (auto and teleop rows filling
  the same scoring spots), give them the same `capGroup` string.
- Ranking points: include win and tie. When a threshold differs by event level, put the regional or district
  value in `threshold` and the others in `thresholdsByEvent`.
- Bonuses that are neither match points nor ranking points (a cooperation bonus that changes a threshold)
  go in `bonuses`.
- `penalties.types[].points` is null for cards and warnings.
- `manualVersion`: the version or date printed on the cover or in the section footers; null if none.

## Quality bar

- Every `scoring`, `rankingPoints`, `robotRules` number is confirmed against the rendered table or rule text.
- Every worksheet id in `kit/worksheet.json` appears exactly once.
- No claim about legality without a rule number.
- When done, report: counts per section, every item with low confidence, and anything in the manual that
  surprised you or that the schema had no place for.

## Kickoff day run sheet

The kickoff site is this repository. The links for the day are in `inputs/<year>.md`.
Downloads and working text go in `work/` (not committed).

1. Read `inputs/2027.md`. Download the manual to `work/2027.pdf`. It is posted during the broadcast,
   usually under `https://firstfrc.blob.core.windows.net/frc2027/Manual/`, so the session's network
   settings must allow that host. If it is encrypted, the code is given on the broadcast:
   `qpdf --password=CODE --decrypt work/2027.pdf work/2027-open.pdf`.
   Then `pdftotext -layout work/2027-open.pdf work/2027.txt` (use `work/2027.pdf` if it was not encrypted).
2. Publish rule search first (seconds, no model):
   `python3 -I kit/extract_rules.py work/2027.txt packs/2027.rules.json`, then
   `python3 -I kit/sync_packs.py`, then `scripts/check.sh`, commit and push. The site shows 2027 with
   rule search and the blank worksheet while the pack is being written.
3. Follow the sections above to produce `packs/2027.json`. To be fast, split it: one agent for
   scoring, ranking, match, game pieces and field; one for robot rules and penalties; then one pass for
   the worksheet, quiz and analysis that reads those results plus the manual. The first agent freezes the
   `scoring` ids before the analysis pass starts, because capabilities and the cycle model point at them.
4. `python3 -I kit/validate.py packs/2027.json` until it passes, then `python3 -I kit/sync_packs.py`,
   `scripts/check.sh`, commit, push. No page code changes. The newest game is selected automatically.
5. List every low confidence item for the maintainer.
6. Team Updates: rerun on the updated manual, compare the packs, and say what changed.

Pushing: a cloud session pushes to its own `claude/...` branch unless the maintainer explicitly says it
may push to `main`. Only `main` deploys to the live site, so say clearly which branch the work is on.
