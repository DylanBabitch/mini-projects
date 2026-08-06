# Atlas Plus

A Chrome extension that adds workload and median-grade search/sort to the
University of Michigan [Atlas](https://atlas.ai.umich.edu) Browse Courses
page — across the **entire** course catalog, not just whatever page of
results Atlas's own filters currently show.

## Why this exists / how it works

Atlas's Browse Courses results only show credits and typical term per
course — workload %, median grade, desire-to-take, etc. only exist on each
course's individual detail page. There's no bulk endpoint for it.

So this extension:

1. Runs a small, throttled background job (`background.js`, on a 1-minute
   `chrome.alarms` tick) that, using **your own logged-in session**:
   - Crawls the Browse Courses listing pages to build a local index of every
     course (code, title, credits) — a few pages per tick.
   - Then visits each course's own detail page to pull out workload %,
     median grade, late-withdrawal rate, pass/fail rate, and the five eval
     percentages (desire to take, understanding, workload, expectations,
     increased interest) — a dozen or so per tick, a few requests at a time.
   - Everything is stored locally in **IndexedDB**, in your browser. Nothing
     is sent anywhere else.
2. Injects a search panel on the Browse Courses page (`content.js`) that
   queries that local database — full-text search, workload range, median
   grade range, and sort by workload/grade — instantly, since it's all
   local by that point.

This is intentionally paced (see the tuning constants at the top of
`background.js`) rather than firing unlimited concurrent requests — it's
running against a real university server with your real session, capped at
8 requests in flight at a time. Within that cap, each 1-minute wake-up does
~45 seconds of continuous work rather than a small fixed batch, so a full
first-time build of the catalog (~16,000 courses) should take on the order
of **30–60 minutes of cumulative browser-open time**. Progress persists
across restarts, and you can watch it via the extension's popup.

Since Atlas's grade/eval data only changes once a semester, the background
job **stops itself** once the catalog is fully indexed and enriched —
it won't keep polling forever. Use the popup's "Refresh dataset" button at
the start of a new semester to wipe the local data and rebuild it.

Some courses genuinely have no evaluation or grade data (too few
respondents, never offered recently, etc.) — those show up with a `—` in
the panel and are excluded when an active filter would otherwise require
data that doesn't exist.

## Installing (unpacked)

1. Open `chrome://extensions`.
2. Enable **Developer mode** (top right).
3. Click **Load unpacked** and select this `extension/` folder.
4. Log into [atlas.ai.umich.edu](https://atlas.ai.umich.edu) as usual (in
   any tab) so the extension's background fetches carry your session.
5. Click the extension icon to see indexing/enrichment progress, or go to
   the **Browse Courses** page — the "Atlas Plus" panel appears right below
   the built-in filters.

## Reusing a built dataset across your own devices

Since the catalog only changes once a semester, you don't have to crawl it
fresh on every device/reinstall:

1. Once a build finishes (popup shows 100%), click **"Export dataset
   (.json)"** in the popup — downloads `courses.json`.
2. Copy that file into `extension/data/courses.json` (create the `data/`
   folder if needed) on whichever copy of the extension you want to skip
   crawling on.
3. Reload the extension there. On startup, it checks for `data/courses.json`
   and — if present and the local store is still empty — loads it directly
   into IndexedDB instead of crawling. Loads instantly either way.
4. To refresh next semester: click "Refresh dataset" to rebuild live, then
   "Export dataset" again to produce an updated file for your other copies.

This only ever writes to your own local IndexedDB from a file you exported
yourself — nothing is sent to or fetched from any server other than Atlas.

## Known limitations

- The panel is a separate section, not a replacement of Atlas's native
  results grid (deliberately — that grid is managed by their own Vue app
  and would fight in-place DOM edits). It doesn't currently combine with
  Atlas's native filters (Subject, School, Level, etc.) — it has its own
  text search instead.
- Listing data comes from Atlas's own JSON API
  (`/api/courses/browse/`, see `parseListingPage` in `background.js`).
  Course detail data (workload/grade/eval) is server-rendered directly into
  each course's page HTML as a `cached-course-data` JSON blob (see
  `fetchCourseDetail`) — no separate API for that one. A redesign of Atlas
  could break either extraction path; check the popup for errors and the
  service worker console (`chrome://extensions` → "service worker" link)
  for details if enrichment stalls.
- The eval percentages (workload, understanding, etc.) are keyed by opaque
  question IDs in that JSON, mapped to labels by cross-referencing one
  course's raw data against its rendered page (see `EVAL_QUESTION_MAP` in
  `background.js`). Worth spot-checking against a course's real page once
  in a while.
- If you're logged out, the background job pauses itself and the popup
  will say so — log back in and resume.
