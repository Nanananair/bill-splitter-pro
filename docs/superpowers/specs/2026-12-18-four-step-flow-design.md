# Four-step bill flow — design

Date: 2026-12-18
Mockups: https://claude.ai/artifact/AMcxZL2EnT7vJTEQbtb7gP (option 1, "One question per screen")

## Why

Splitting a real bill takes too many taps. The typical case for this app's owner:
about 10 people, most dishes shared, and 3–4 people skipping a few things (a
vegetarian, someone not drinking). Today that means:

- every scanned item arrives "not shared" and assigned to nobody, so each one is
  tapped through person by person;
- you must add people before you can import a scan;
- sharing the result is one person at a time (10 trips through the share sheet).

The goal is a flow a first-time user grasps without explanation, where the common
case — "everyone shared everything except a few skips" — takes close to zero taps,
and the whole bill can be sent to the group chat in one go.

## Goals

- Four screens, one question each: **Snap → Who was there? → Anyone skip
  something? → Share**.
- Every item starts split evenly among everyone. The user only marks exceptions.
- Share the whole bill in one action (one group-chat message), as well as
  per-person.
- Keep every capability the app has today (listed under "Capability map").
- Same four steps on phone and laptop (centred column on wide screens).

## Non-goals

- Proportional tax / service charge. Tax, service charge and tips stay ordinary
  items, exactly as today (decided by the owner). They start with everyone
  included, so they split evenly like any shared dish.
- Shared links where friends tick their own items (mockup option 5).
- AI "describe the split in words".
- Saved groups ("Same as last time") — shown in the mockup, but out of scope for
  this change; see "Left for later".
- Changes to the receipt-scanning API.

## Anti-goals (would make this a failure even if it works)

- A first-time user gets stuck or can't tell what to do next on any screen.
- The common case costs more taps than today.
- Any total changes for an existing saved bill, or totals stop summing exactly to
  the grand total.
- A capability that exists today disappears without a home in the new flow.

## Approaches considered

- **A. One change: the new four-step flow with whole-bill sharing built into
  step 4.** Screens rebuilt; store, maths, persistence and scanning reused.
  **Chosen by the owner.**
- B. Two changes: ship "Share whole bill" into today's summary first, then the
  flow. Rejected: the owner preferred one change.
- Keeping the desktop three-column table as an "everything at once" view.
  Rejected: the app is used mostly on phones; one layout to maintain.

## The flow

Steps are shown as progress dots at the top. The order is a guide, not a lock:
tapping a dot jumps to that step, and Back goes one step back. The current step
is persisted with the bill, so reopening the app lands on the step you left.

### Step 1 — Snap the receipt

- Primary: **Take photo** (camera). Secondary: **Choose from photos**. Link:
  **Type items in instead** → jumps to step 2 (if no people yet) or step 3, with
  the "Add item" row focused.
- No people are required to scan. While scanning, show progress; on failure, the
  existing error toast and stay on step 1.
- On success, items go **straight into the bill** (no separate "review, then Add
  to bill" stage); reviewing happens on step 3. Detected currency is applied as
  today. Then advance to step 2 (or step 3 if people already exist).
- If the bill already has items, scanning adds to them (as today) — step 1 shows a
  small "N items on this bill" note with a way to continue without scanning.

### Step 2 — Who was there?

- One input that accepts a single name or a pasted, comma- (or newline-)
  separated list; each name becomes a chip. Duplicate names are rejected with the
  existing message. Chips can be removed (✕) and renamed (tap the chip).
- Hint: "Just a number works too: 10" — typing a bare number N adds people named
  "Person 1" … "Person N", renamable later.
- **Next** is enabled once there is at least one person.

### Step 3 — Anyone skip something?

The single list where everything about items happens.

- Each row: name, who has it ("Everyone" or "N people"), price.
- Tapping a row opens it in place: a grid of everyone; tapping a person takes
  them off (greyed and struck through) or back on. The open item also lets you
  **edit name and price** and **Remove item**.
- **"Not equal amounts?"** inside an open item reveals −/+ per person, for cases
  like "Rahul had 2 of the 4 beers". The numbers are **shares of the line's
  price** (decided by the owner): "Kingfisher ×4 · ₹1,000" with Rahul 2, Amit 1,
  Dev 1 splits ₹500 / ₹250 / ₹250. The line's price never changes.
  - When opened, everyone currently on the item starts at 1. *(my call)*
  - −/+ move in whole steps; a typed value may be fractional (e.g. 0.5), as
    today. *(my call)*
  - **Split equally again** sets everyone on the item back to 1. *(my call)*
  - 0 means "not on this item", same as tapping them off.
- **+ Add item** row at the end: name and price (a negative price is a discount,
  as today).
- A currency chip (e.g. "₹ INR") at the top of the list; tap to change (same list
  as today's header picker).
- If an item ends up with nobody on it, it is flagged (today's "Unassigned"
  badge and notice), since its money would otherwise vanish from the total.
- Button: **Done · see the split**.

### Step 4 — Share

- Header: bill total, number of people.
- One row per person with their total; tapping a row expands their breakdown
  (today's per-person lines), with per-person **Share** (image card, as today) and
  **Copy text**.
- Primary: **Share with group** — one message via the OS share sheet (falls back
  to clipboard, as today's per-person share does):

  ```
  Bill total: ₹6,240 · 10 people
  Priya ₹343
  Rahul ₹839
  …
  ```

  Exact wording is the builder's call; it must list every person and total, and
  the per-person amounts must equal what step 4 shows. In a person's breakdown
  and image card, a weighted line reads like "2 of 4 shares · Kingfisher ×4".
  *(my call)*
- No "send each person their own" button (decided by the owner): the group
  message is the one action; a person's own image card stays available in their
  expanded row.
- Any unassigned-item warning from step 3 is repeated here.

### Around the steps

- A small menu (top right) holds: **New bill** (today's "clear all", with
  confirm), theme toggle, Install app.
- Laptop: the same four steps, in a centred column (max width ~ a phone-and-a-
  half). The three-column desktop layout and the desktop table are removed.

## Behaviour changes to the data rules

1. **Items start with everyone.** Scanned and hand-added items are created as
   shared items including every current person. (Today scanned items default to
   not shared, assigned to nobody.)
2. **People added later.** Today a new person is added to *every* shared item,
   even ones where someone was taken off. New rule: a new person joins an item
   only if that item currently includes everyone; items with exceptions stay as
   they are. Rationale: once you've marked exceptions on an item you've decided
   who had it.
3. **Shared items take weights.** Today a shared item treats every included
   person as weight 1 (`src/store/selectors.ts`, `allocateForItem`). New rule:
   each person's value is a weight and the line price is split by weight with
   the existing largest-remainder allocation, so shares still sum exactly to the
   line price. Saved bills have only 0/1 values on shared items, so their totals
   do not change; the stored scale for weights is the builder's call (a
   migration is needed only if existing 0/1 values are rescaled).
4. **One kind of item for new items.** Every scanned or hand-added item is a
   shared (weighted) item; the "Shared" checkbox goes away. Not-shared quantity
   items already in saved bills keep today's unit-price × quantity maths and
   totals; how they are shown on step 3 is the builder's call. *(my call)*
5. **Nobody on an item.** A shared item with nobody on it is flagged like
   today's unassigned not-shared items, instead of silently dropping out of the
   total. *(my call)*
6. A new person joining an item that includes everyone gets weight 1, even if
   others' weights are unequal. *(my call)*
7. Everything else — rounding, currency handling, persistence in
   `src/store/useBillStore.ts`, scanning in `src/lib/api.ts` and `api/` — is
   unchanged.

## Capability map (today → new home)

| Today | New flow |
|---|---|
| Scan receipt, currency detected | Step 1 |
| Review/edit/delete scanned lines before adding | Step 3, open item: edit / Remove |
| Add item by hand, discounts (negative price) | Step 3, "+ Add item"; step 1 link |
| Add / remove / rename people | Step 2 |
| Shared items split among included people | Step 3 (default: everyone) |
| Per-person quantities, incl. fractions | Step 3, "Not equal amounts?" (shares of the line price) |
| Unassigned items flagged | Step 3 badge, step 4 notice |
| Currency picker | Step 3 currency chip |
| Per-person totals and breakdown | Step 4 rows, expand for lines |
| Per-person share image / copy text | Step 4 expanded row |
| Clear all | Menu → New bill |
| Theme, Install app | Menu |
| Bill survives reload | Unchanged; step also restored |
| **New:** share whole bill | Step 4 primary button |

## Left to the builder

- Component structure, file names, routing vs. in-store step state.
- Exact copy beyond the headings in the mockup; group-message wording.
- How existing saved bills that contain not-shared quantity items are shown on
  step 3 (they must keep their totals).
- Test strategy, beyond: existing maths tests keep passing; new tests cover the
  two data-rule changes, the combined share text, and the step-3 interactions.

## Left for later

- Saved groups ("Same as last time").
- A "send each person their own image" walk-through.
- Shared link where friends tick their own items.
- AI "describe the split in words".
