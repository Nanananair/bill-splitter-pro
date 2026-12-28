# Shared bill links — implementation plan

**Goal:** a link in the shared message that opens a view-only copy of the bill.
**Spec:** `docs/superpowers/specs/2026-12-28-shared-bill-links-design.md`

**Architecture:** the client posts a compact snapshot (names, items, per-person
quantities) to `POST /api/bills`, which validates it and stores it in Upstash
Redis for 90 days under a random 128-bit id. `/b/<id>` renders a separate page
that reads `GET /api/bills?id=` and runs the *same selectors* as the Share step,
so the amounts cannot differ. It never touches the viewer's own bill store.

## Tasks

- [x] **1. Snapshot format** — `api/_lib/sharedBill.ts` (dependency-free, used by
  server and client): `SharedBill`, `parseSharedBill(input): SharedBill | null`,
  `isBillId(v)`. Caps: 200 people, 500 items, 120-character names.
- [x] **2. API** — `api/_lib/redis.ts` (client shared with the rate limiter) and
  `api/bills.ts`. POST: origin check, rate limit under its own key, 400 on a bad
  bill, 413 when too big, 503 without Redis, 201 `{ id }`. GET: 404 for a bad,
  unknown or expired id; `no-store`.
- [x] **3. Client link** — `src/lib/billLink.ts`: `toSharedBill`,
  `fromSharedBill`, `getBillLink` (reuses the link for an unchanged bill, waits
  at most 4 s, resolves to no link rather than failing), `personLink`,
  `fetchSharedBill`.
- [x] **4. Messages** — `buildGroupText` / `buildPersonText` take an optional
  link; the Share step creates it on tap, never before.
- [x] **5. Shared page** — `src/components/shared/SharedBillPage.tsx`, routed in
  `src/main.tsx`; `noindex` on `/b/*` in `vercel.json`.
- [x] **6. README, full checks, browser run.**

## Review focus

- Saving is slow and the browser no longer counts the tap: ask for one more tap,
  which then has the link ready.
- Two people with the same name: identified by position, not name.
- Everyone at the table opens the link from one Wi-Fi: reads aren't rate-limited.
- Items nobody is on: the shared page says so, as the Share step does.
- `?p=` out of range: show the list of names.
