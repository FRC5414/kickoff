#!/usr/bin/env bash
# Run before every push. Exits non-zero on any failure.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== validate packs"
for pack in packs/[0-9][0-9][0-9][0-9].json; do
  echo "$pack"
  python3 -I kit/validate.py "$pack"
done

# A fingerprint of every served file that a script generates.
snapshot() {
  find site/packs site/sketcher site/worksheet.json -type f -print0 | sort -z | xargs -0 cksum
}

echo "== site/ is in sync with packs/, kit/ and sketcher-src/"
before="$(snapshot)"
python3 -I kit/sync_packs.py
python3 -I sketcher-src/build.py
after="$(snapshot)"
if [ "$before" != "$after" ]; then
  echo "FAIL: site/ was out of date. It has now been rebuilt: review the change, commit it and run this again."
  exit 1
fi

echo "== sketcher math tests"
node sketcher-src/test.js

echo "All checks passed."
