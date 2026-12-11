#!/usr/bin/env bash
set -euo pipefail

# Sync a completed sprint day as a real GitHub Issue on Students Performance Tracker
# Usage: ./scripts/sync-project.sh "Day 3: Auth & RBAC Guard" "Built JWT login, role checks, and LoginPage."

if [ "$#" -lt 1 ]; then
  echo "Usage: $0 \"<Day & Component Focus>\" [\"<Summary / Commit Details>\"]"
  exit 1
fi

DAY_TITLE="$1"
ITEM_BODY="${2:-Completed daily CS Crest sprint deliverables.}"

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if [ -z "${GH_TOKEN:-}" ] && [ -f "$ROOT_DIR/.staging/.gh_token" ]; then
  export GH_TOKEN="$(cat "$ROOT_DIR/.staging/.gh_token")"
fi

REPO="pkwritescode/CS-Crest"
OWNER="jaganathankt"
PROJECT_NUMBER="3"
PROJECT_ID="PVT_kwHOB1vezM4Bti8V"
STATUS_FIELD_ID="PVTSSF_lAHOB1vezM4Bti8Vzhrr76A"
DONE_OPTION_ID="98236657"
TEAM_FIELD_ID="PVTSSF_lAHOB1vezM4Bti8Vzhsf_0s"
DATABASE_OPTION_ID="2e37ba3b"

FULL_TITLE="PR-13 ${DAY_TITLE}"

# 1. Create a real GitHub Issue (gives it the green open-issue icon instead of a dotted draft)
ISSUE_URL=$(gh issue create \
  --repo "$REPO" \
  --title "$FULL_TITLE" \
  --body "$ITEM_BODY")

# 2. Add the Issue to Students Performance Tracker and capture its Project Item ID
ITEM_ID=$(gh project item-add "$PROJECT_NUMBER" \
  --owner "$OWNER" \
  --url "$ISSUE_URL" \
  --format json | python3 -c "import sys, json; print(json.load(sys.stdin)['id'])")

# 3. Set Status = Done and Team = Database
gh project item-edit \
  --id "$ITEM_ID" \
  --project-id "$PROJECT_ID" \
  --field-id "$STATUS_FIELD_ID" \
  --single-select-option-id "$DONE_OPTION_ID"

gh project item-edit \
  --id "$ITEM_ID" \
  --project-id "$PROJECT_ID" \
  --field-id "$TEAM_FIELD_ID" \
  --single-select-option-id "$DATABASE_OPTION_ID"

echo "Synced to Students Performance Tracker: $FULL_TITLE ($ISSUE_URL | Item ID: $ITEM_ID | Team: Database | Status: Done)"
