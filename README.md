# Pearadox kickoff site

A small static site for FRC kickoff weekend, for kickoff.pearadox5414.org. It is public and has no login.

- **Kickoff Hub** (`/`): game summary, rules worksheet, manual search, score calculator, robot planner,
  past games and a rules quiz.
- **Krayon Sketcher** (`/sketcher/`): click and drag side view sketches of robot ideas, drawn to scale.

Saved work stays in each visitor's browser. No accounts, no cookies, no analytics, no outside requests.

## Layout

| Path | What it is |
|------|------------|
| `site/` | Everything Vercel serves, and nothing else |
| `packs/` | Raw game packs and rule text, one pair per year |
| `kit/` | Prompt, schema, validator, rule extractor, worksheet questions, `sync_packs.py` |
| `sketcher-src/` | Sketcher sources, `build.py`, math tests |
| `inputs/` | Links the maintainer fills in on kickoff day |
| `research/` | Notes gathered before the season |
| `scripts/check.sh` | Run before every push |

Do not edit `site/packs/`, `site/sketcher/` or `site/worksheet.json` by hand. Scripts write them.

## Preview

```
python3 -m http.server --directory site
```

Then open http://localhost:8000. This preview does not send the security headers that Vercel does.

## Adding a game

1. Put `<year>.json` and `<year>.rules.json` in `packs/` (see `kit/PROMPT.md`).
2. Run `python3 -I kit/sync_packs.py`.
3. Run `scripts/check.sh`, commit, push.

A year with only a rules file shows up with rule search and a blank worksheet until its pack is added.

After editing the sketcher sources, run `python3 -I sketcher-src/build.py`.

## Deploy

1. In Vercel, add a new project from this repository. Framework preset: Other. No build command.
   `vercel.json` already sets the output folder to `site`.
2. Add the domain `kickoff.pearadox5414.org` to the project and create the DNS record Vercel shows.
3. Pushes to `main` deploy to the live site.
