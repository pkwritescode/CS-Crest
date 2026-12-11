---
description: Promote the next pending day of the CS Crest 17-day sprint from .staging/cs-crest/, commit, push, and log a Done issue in Students Performance Tracker.
---

# Daily Sprint Execution & Tracking Workflow

Follow these steps in order for each daily run:

1. **Identify Today's Day Number**
   - Read `PROGRESS.md` at the repository root and find the first day whose Status is `Pending` (let this be `N`, e.g., `1`, `2`, `3`, ...).
   - Check `.staging/SPRINT_MANIFEST.json` for Day `N`'s title, summary, and exact file list.

2. **Promote Today's Slice Into `cs-crest/`**
   - Run `./scripts/promote-day.sh N` from the repository root.
   - This copies **only** Day `N`'s normalized files from `.staging/cs-crest/` into `cs-crest/` without touching `.staging/` or `C.zip` (both are gitignored).
   - Verify `git status` shows only the expected files in `cs-crest/`.

3. **Update `PROGRESS.md`**
   - Mark Day `N`'s Status as `Done` and fill in today's date (`YYYY-MM-DD`).

4. **Commit & Push**
   - Stage `cs-crest/` and `PROGRESS.md`.
   - Commit with: `feat(day-NN): <Component Focus>` (zero-padded `NN`, e.g., `feat(day-01): Project & Database Schema`).
   - Push to `origin main`.

5. **Update GitHub Project (`Students Performance Tracker` — `PR-13`)**
   - Run `./scripts/sync-project.sh "Day N: <Component Focus>" "<Summary> (commit <SHORT_HASH>)"` from the repository root.
   - This creates a real GitHub Issue in `pkwritescode/CS-Crest` (green open-issue icon), adds it to `jaganathankt` Project `#3`, sets **Team** to **`Database`**, and sets **Status** directly to **`Done`** (leaving **Assignees** untouched).
   - Record the returned Issue URL / Item ID and short commit hash in `PROGRESS.md`.
