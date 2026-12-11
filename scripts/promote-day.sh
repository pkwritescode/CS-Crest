#!/usr/bin/env bash
set -euo pipefail

# Promote a single day's normalized files from .staging/cs-crest/ into cs-crest/
# Usage:
#   ./scripts/promote-day.sh today     # Auto-selects today's entry by date (YYYY-MM-DD)
#   ./scripts/promote-day.sh 7         # Promotes Day 7 explicitly

if [ "$#" -ne 1 ]; then
  echo "Usage: $0 <DAY_NUMBER (7-18) | today>"
  exit 1
fi

ARG="$1"
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
MANIFEST="$ROOT_DIR/.staging/SPRINT_MANIFEST.json"
STAGE_DIR="$ROOT_DIR/.staging/cs-crest"
TARGET_DIR="$ROOT_DIR/cs-crest"

if [ ! -f "$MANIFEST" ]; then
  echo "Error: $MANIFEST not found."
  exit 1
fi

python3 - "$ARG" "$MANIFEST" "$STAGE_DIR" "$TARGET_DIR" <<'PY'
import datetime, json, os, shutil, sys

arg, manifest_path, stage_dir, target_dir = sys.argv[1:5]
with open(manifest_path, "r", encoding="utf-8") as f:
    manifest = json.load(f)

if arg == "today":
    today_str = datetime.date.today().isoformat()
    matches = [k for k, v in manifest.items() if v.get("date") == today_str]
    if not matches:
        print(f"No sprint slice scheduled for {today_str} (schedule runs 2026-12-08 to 2026-12-19).")
        sys.exit(0)
    day = matches[0]
else:
    day = arg

if day not in manifest:
    print(f"Error: Day {day} not found in manifest (valid: 7-18 or 'today').")
    sys.exit(1)

entry = manifest[day]
print(f"=== Promoting {entry['title']} ({entry.get('date', '')}) ===")
for rel in entry["files"]:
    src = os.path.join(stage_dir, rel)
    dst = os.path.join(target_dir, rel)
    if not os.path.exists(src):
        print(f"  [MISSING] {rel}")
        sys.exit(1)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    shutil.copy2(src, dst)
    print(f"  + cs-crest/{rel}")

day_padded = str(day).zfill(2)
short_title = entry["title"].split(": ", 1)[-1]
print("\nNext commands:")
print("  git add cs-crest/ PROGRESS.md")
print(f"  git commit -m \"feat(day-{day_padded}): {short_title}\"")
print("  git push origin main")
print(f"  ./scripts/sync-project.sh \"{entry['title']}\" \"{entry['summary']}\"")
PY
