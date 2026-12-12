---
name: refresh-data
description: Rebuild Historrery's event data and report what changed. Use when the user asks to refresh, re-fetch, rebuild or update the data, after editing data/curation.json or scripts/build-events.mjs or fetch-wikidata.mjs, or asks how coverage (regions, eras, kinds) changed. Runs the pipeline in the right order (fetch → build → details → build) and compares the coverage report against git.
---

# Refresh data

The pipeline has an order that is easy to get wrong: shelf details are fetched *for the events in `events.json`*, so the build has to run before and after `data:details`. The coverage report is the thing the user cares about; this skill's real output is **what changed and whether it looks right**.

## 1. Pick the scope

Choose the smallest run that covers the change. Say which one you picked and why.

| Change | Run |
|---|---|
| Only `data/curation.json` or `build-events.mjs` changed | **Rebuild**: steps 3–6 (skip the fetch) |
| New or changed query in `fetch-wikidata.mjs` for some categories | **Partial fetch**: `node scripts/fetch-wikidata.mjs <category ids…>`, then steps 3–6 |
| User asks for fresh Wikidata / it has been weeks | **Full**: steps 2–6 (~5 min fetch, more for details) |
| Territories (Cliopatria) | Not this skill's loop: `npm run data:territories`; needs `data/cliopatria/cliopatria.geojson` downloaded first |

Category ids are the `id` fields of `CATEGORIES` in `scripts/fetch-wikidata.mjs`.

## 2. Fetch (full or partial only)

- `npm run data:fetch` (or the partial command). Run it in the background; it takes minutes and pauses between queries on purpose. Don't shorten the pauses: it's a shared public endpoint.
- Read the output for lines containing **`FAILED`**. A failed category keeps its old file in `data/raw/`, so the build still works but is stale for that category. List failures in the report; offer to retry just those ids.

## 3. Build

```sh
node scripts/build-events.mjs | tee data/coverage-report.txt
```

Use `node` directly, not `npm run`, so npm's header lines don't end up in the saved report.

## 4. Details

`npm run data:details` fetches only events missing from `data/cache/event-details.json`. Skip it if the build added no new events. Never pass `--refresh` unless the user asks for it (it re-fetches everything).

## 5. Build again

Same command as step 3, so new details land in `public/data/details/<shard>.json`.

## 6. Report

Compare against the last committed state:

```sh
git diff --stat -- public/data data/coverage-report.txt
git diff -- data/coverage-report.txt
```

If the committed report is older than the last commit that touched `public/data/events.json` (`git log -1 --format=%ad -- <path>` for both), the baseline is stale: say so, and compare kept counts against `jq length` of the committed `events.json` (`git show HEAD:public/data/events.json`) as well.

Write a short report, numbers first:

- **Kept** events: before → after, and the `Dropped` breakdown if it moved.
- **By region** and **by era**: list rows that moved by more than ~5% or ~30 events. Call out Europe's share specifically: regional balance is a standing goal (see `docs/data-spike.md`, "Regional coverage pass").
- **New "No coordinates" items**: these are candidates for `lat`/`lon` in `data/curation.json`.
- **Curation fixes applied**: if the count dropped, an entry may no longer match anything (an id changed or an item was deleted on Wikidata).
- Anything surprising, with a guess at the cause and a suggested fix (a curation entry, a bar in `build-events.mjs`).

Then sanity-check: `public/data/events.json` parses and the count matches the report. If the dev server is running, mention the user can reload to see it.

## Don't

- Don't commit. The user reviews the diff first; offer a commit message.
- Don't edit `curation.json` or the bars to "fix" the numbers without asking: report and propose.
- Don't touch `data/raw/` or `data/cache/` by hand; they're git-ignored caches.
