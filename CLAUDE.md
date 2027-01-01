# Pearadox kickoff site

A static site for FRC Team 5414 Pearadox at kickoff.pearadox5414.org. About 60 students, mostly on
phones, and visiting teams use it on kickoff weekend to understand the new game. See `README.md` for
the layout.

## Rules

- **The site and this repository are PUBLIC.** Nothing private goes under `site/` or anywhere in the
  repo: no student or mentor names, no team-internal notes, no keys or manual codes.
- **No em dashes** in any writing: docs, UI copy, comments, commit messages.
- **Every commit must be authored as `FRC5414 <pearlandFRC@gmail.com>`.** At the start of any session
  that commits, run `git config user.name FRC5414` and `git config user.email pearlandFRC@gmail.com`.
  Vercel's free plan deploys to production only commits by the connected account.
- Run `scripts/check.sh` before any push.
- Pages must stay usable at 390 px wide with no sideways page scroll, in light and dark.
- No third-party requests, cookies or analytics. The security policy in `vercel.json` is
  `default-src 'self'`, so no inline `<script>`, `<style>` or `style="..."` attributes.
  Set styles from script through `element.style` instead.
- `site/packs/`, `site/sketcher.*`, `site/model.js` and `site/worksheet.json` are generated. Edit `packs/`,
  `sketcher-src/` or `kit/`, then run `kit/sync_packs.py` or `sketcher-src/build.py`.
- The Hub's "Shots and reach" tab is `site/shots.js` (page) and `site/mechmath.js` (pure math, tests in
  `sketcher-src/mech.test.js`). Both are written by hand. It reuses `sketcher-src/model.js` through
  `site/model.js`.
- The Hub loads its game list from `site/packs/index.json`. Adding a game must not need a code change.
- **Every link is relative and every page sits at the top of `site/`.** The site runs at a domain root
  and under `/kickoff/` on GitHub Pages, so a link that starts with `/` breaks one of them.
  `scripts/check.sh` fails on one.
- **Hosting:** GitHub Pages, deployed by `.github/workflows/pages.yml` on every push to `main` (it runs
  `scripts/check.sh` first and publishes `site/`). Pages cannot send the security headers in
  `vercel.json`; that file is kept for a later move to Vercel.

## Kickoff day run sheet

1. Read `inputs/2027.md` for the links.
2. Download the manual into `work/` (not committed). If it is encrypted:
   `qpdf --password=CODE --decrypt work/2027.pdf work/2027-open.pdf`.
3. `pdftotext -layout work/2027-open.pdf work/2027.txt` (use `work/2027.pdf` if not encrypted).
4. `python3 -I kit/extract_rules.py work/2027.txt packs/2027.rules.json`
5. `python3 -I kit/sync_packs.py && scripts/check.sh`, then commit and push. Do this first, so rule
   search is live within minutes.
6. Follow `kit/PROMPT.md` to produce `packs/2027.json`, split across subagents as it describes.
7. `python3 -I kit/validate.py packs/2027.json`, `python3 -I kit/sync_packs.py`, `scripts/check.sh`,
   commit, push.
8. List every low confidence item for the maintainer.

A cloud session pushes to its own `claude/...` branch unless the maintainer explicitly says it may push
to `main`. Only `main` deploys to production, so say which branch the work is on.
