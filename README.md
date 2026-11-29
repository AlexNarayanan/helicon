# Helicon

Self-hosted concert-attendance tracker enriched with [setlist.fm](https://www.setlist.fm/) data, plus a personal vinyl record collection enriched with [Discogs](https://www.discogs.com/) data. Single sentinel user (no auth). Tracks attended and planned shows, pulls the full lineup automatically, and visualizes history via timeline, map, and aggregate reports. The vinyl side lets you check whether you already own a record (by search or barcode scan) before buying a duplicate, and catalog what you own with its own reports.

See `CONTEXT.md` for the vinyl domain glossary and `docs/adr/` for the one record-identity decision behind it.

**Note: this repo uses Podman, not Docker.** Use `podman compose` locally; CI uses Docker.

---

## Stack

| Layer | Choice | Why |
|---|---|---|
| Frontend/server | SvelteKit + TypeScript, adapter-node | Svelte's reactivity and `tweened` stores make D3/SVG animation natural; no virtual-DOM fight |
| Database | Postgres 16 + Drizzle ORM | Window functions and CTEs for aggregates; Drizzle gives type-safe SQL without hiding it |
| Styling | Tailwind + CSS custom properties | 4 theme palettes via CSS vars; no JS theme switching |
| Charts | LayerChart + D3 | LayerChart for composable Svelte chart primitives; raw D3 for the animated helicon icon |
| Map | MapLibre GL JS + OSM tiles | No API key; open-source; self-hostable tile server later |
| Barcode scanning | `@zxing/browser` | In-browser camera decoding across Chrome/Firefox/Safari without relying on the native `BarcodeDetector` API |
| Testing | Vitest + Playwright + Testcontainers | Fully headless; no mocks for the DB layer — real Postgres per test file |

---

## Data model

```
users        sentinel row only (MVP; id=1 hardcoded in routes)
artists      globally deduplicated by setlistfm_mbid
venues       globally deduplicated by setlistfm_id; lat/lng cached
tours        (artist_id, name) unique
shows        (venue_id, show_date) unique — one real-world event
performances (show_id, artist_id) unique — one row per artist per show
             billing_order: 0=first support … N=headliner
             raw_json: full setlist.fm payload for re-derivation
attendances  (user_id, show_id) unique — status: confirmed | planned
songs        (artist_id, normalized_name) unique
setlist_songs → performance (not setlist); covers link to cover_artist_id
records      (user_id, normalized_artist_name, normalized_album_title) unique
             artist is a plain-text field, not a shared artists row (see ADR 0001)
             raw_json: full Discogs release payload for re-derivation
```

**Key design decisions**

- `performances` is symmetric — opener and headliner are equal rows, so "most-seen artist" and "songs heard across all support sets" are plain GROUP BYs.
- `raw_json` stores the full setlist.fm payload so structured data can be re-derived without re-hitting the API.
- Global deduplication of artists/venues/songs means aggregations across attendances are trivial joins.
- Billing order is a heuristic: setlists sorted by `lastUpdated` ascending (headliners are edited last/most). Reorder UI is a tracked follow-up.

---

## Attendance create flow

1. User searches for an artist + date; server calls setlist.fm.
2. On selection, server fetches the seed setlist, extracts `venue.id` + `eventDate`.
3. Calls `searchSetlists({ venueId, date })` and pages through results (cap: 5 pages / 250 setlists).
4. Upserts `venue`, `show`, `artist`, `tour`, `performance`, and `setlist_songs` for every discovered artist at that venue+date.
5. Upserts the `attendance` row. Returns `{ attendanceId, showId, performanceCount }`.

The seed artist is explicitly merged if missing from venue+date results (rare API inconsistency).

**Planned shows:** when `show_date` passes, a "Fetch setlist" button calls the resync endpoint and sets `attendance_status = confirmed`.

---

## setlist.fm client

- Rate-limited to 2 req/s (token bucket).
- In-memory LRU cache to avoid repeat fetches within a session.
- Automatic retries with exponential backoff on 429/5xx.

---

## Vinyl collection

Add a record via `/records/new`: search by artist/album text or scan a barcode (camera access, requires HTTPS in production). Results show immediately whether a match is already in your collection; adding a new one fetches the full Discogs release detail for metadata (year, format, genre/style, cover art). Manual entry is available when Discogs has no match. Dedup is by `(artist name, album title)` only — pressing/edition is not tracked.

The nav switches between a "Shows" sub-nav and a "Records" sub-nav based on the current path (`/records*` vs. everything else) — there's no separate mode toggle. Vinyl reports (most-owned artists, collection growth over time) live at `/records/reports`, a page separate from the show-reports `/reports` page, though both call the same `/api/reports` endpoint.

### Discogs client

- Rate-limited to 1 req/s (Discogs allows ~60/min authenticated).
- Same LRU cache + retry-with-backoff shape as the setlist.fm client.
- `searchReleases` (text query or barcode) for listing candidates; `getRelease` for authoritative detail once a release is selected.

---

## Test architecture

- **Testcontainers**: fresh Postgres per test file; migrations applied on spin-up. No mocks for the DB layer.
- **MSW**: intercepts setlist.fm/Discogs HTTP with fixture JSON checked into `tests/fixtures/setlistfm/` and `tests/fixtures/discogs/`.
- **Playwright E2E**: also uses MSW via `page.route()`, so no real network calls.
- Fixed timestamps via an injected `Clock` interface (not yet wired everywhere — tracked TODO).

---

## Dev setup

```bash
cp .env.example .env          # fill in SETLISTFM_API_KEY and DISCOGS_API_TOKEN
podman compose up -d postgres
pnpm install
pnpm db:seed                  # migrations + sentinel user (id=1)
pnpm dev                      # http://localhost:7000
```

## Test commands

```bash
pnpm test          # unit
pnpm test:db       # DB integration (Testcontainers)
pnpm test:api      # API integration (Testcontainers + MSW)
pnpm test:e2e      # Playwright E2E
pnpm test:visual   # screenshot regression
pnpm test:smoke    # production image smoke test (podman)
```

## Production deploy

The app is served under the `/helicon` path prefix so it can run alongside other apps behind a shared external Caddy reverse proxy.

```bash
cp .env.prod.example .env.prod   # set POSTGRES_PASSWORD, SETLISTFM_API_KEY
make prod-up
```

The compose stack exposes the app on port 7000. Add this to your shared Caddy config:

```caddy
yourdomain.com {
    reverse_proxy /helicon* helicon-app:7000
    # other apps…
}
```

Use `reverse_proxy` (not `handle_path`) so the `/helicon` prefix is passed through to the app intact. The entrypoint (`scripts/entrypoint.sh`) runs `scripts/seed.mjs` (plain-JS migrator + sentinel insert) then `node build/index.js` on every start.
