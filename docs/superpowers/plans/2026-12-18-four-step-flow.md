# Four-Step Bill Flow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the tabbed/three-column UI with a four-step flow (Snap → Who was there? → Anyone skip something? → Share), where items default to everyone, shared items can be split by weights, and the whole bill is shared in one message.

**Architecture:** The Zustand store (`src/store/useBillStore.ts`) gains a persisted `step`, weighted shared items (all values stored in milli), and a few flow actions; `src/store/selectors.ts` allocates shared items by weight. New step components live in `src/components/flow/`; `src/App.tsx` renders one step at a time in a centred column on every screen size. Old screen components are deleted.

**Tech Stack:** React 18, TypeScript, Zustand (persist), Tailwind + shadcn-style `src/components/ui`, Vitest + Testing Library, lucide-react, sonner.

**Spec:** `docs/superpowers/specs/2026-12-18-four-step-flow-design.md` (mockups: option 1 in https://claude.ai/artifact/AMcxZL2EnT7vJTEQbtb7gP)

## Global Constraints

- Tax, service charge and tips are ordinary items. No proportional splitting anywhere.
- Money is integer minor units; every split must sum exactly to its line total (use `allocateByQuantity` in `src/lib/money.ts`).
- Existing saved bills must keep identical per-person totals after upgrade.
- Same four steps on phone and laptop: one centred column, `max-w-xl`. No desktop table, no tabs.
- Every new or scanned item is a shared item including every current person. Legacy not-shared (quantity) items only come from saved bills.
- Step-4 primary action is **Share with group**; there is no "send each person their own" button.
- Touch targets ≥ 44px (`h-11` minimum) on step controls.
- User-provided names render as text only (no `dangerouslySetInnerHTML`).
- Run tests with `npx vitest run <file>`; full suite `npm test`; also `npm run typecheck` and `npm run lint` before the final commit. Baseline: 42 tests passing (`npm ci` first if `node_modules` is missing).

## Review Focus

1. Scan before adding anyone, then add people → every scanned item includes all of them (Task 2 test `scan first then people joins everyone`).
2. Someone is ticked off every person on an item → item is flagged on step 3 and step 4, and its price is not silently counted in anyone's total (Task 1 test `shared item with nobody is unassigned`; Task 7 test `shows the unassigned warning`).
3. Uneven weights and fractions still sum exactly: ₹1,000 at 2:1:1 → 500/250/250; ₹10,001 at 0.5:1:1 sums to 10001 (Task 1 tests).
4. Pasted names with blanks, case-duplicates, and newlines: `"Priya, , priya,Rahul\nAmit"` adds Priya, Rahul, Amit and reports one duplicate (Task 2 test `addPeopleFromText parses lists`).
5. An old v2 saved bill (shared values 0/1, not-shared quantities) loads with the same totals (Task 1 test `migrates v2 shared values to milli weights`).

---

### Task 1: Weighted shared items in the maths and persisted data

**Files:**
- Modify: `src/store/selectors.ts`, `src/store/useBillStore.ts`, `src/types.ts` (doc comment only)
- Test: `test/store.test.ts`, `test/share.test.ts` (update expectations from `1` to `MILLI` for shared values)

**Interfaces:**
- Produces: shared item `quantitiesMilli[personId]` is a weight in milli (`MILLI` = one share, `0` = off). `toggleShared(itemId, personId, included)` writes `MILLI`/`0`. `setQuantityMilli` is used for weights too. `selectUnassignedItems(state)` returns any item (shared or not) whose values sum to 0. Persist `version: 3`.

- [ ] **Step 1: Write failing tests in `test/store.test.ts`**

```ts
it("splits a shared item by weight", () => {
  // people A,B,C; shared item 100000 (₹1,000); weights 2:1:1
  setQuantityMilli(item, A, 2 * MILLI)
  expect(selectTotals(state).perItem[0]!.perPersonMinor).toEqual({ [A]: 50000, [B]: 25000, [C]: 25000 })
})
it("weighted fractional split sums exactly", () => {
  // shared 10001, weights 0.5:1:1 → sum of perPersonMinor === 10001
})
it("shared item with nobody is unassigned", () => {
  // toggle everyone off → selectUnassignedItems has it; grandTotalMinor excludes it
})
it("migrates v2 shared values to milli weights", () => {
  // call the persist migrate (export it as `migrateBill(persisted, fromVersion)`) with a v2 shape:
  // shared {a:1,b:0}, not-shared {a:2000}; expect shared {a:1000,b:0}, not-shared unchanged,
  // and selectTotals per-person identical to the pre-migration expectation
})
```

Update existing assertions that expect a shared value of `1` (e.g. `test/store.test.ts:44,45,217`) to `MILLI`.

- [ ] **Step 2: Run `npx vitest run test/store.test.ts` — expect the new tests to FAIL**

- [ ] **Step 3: Implement**
  - `selectors.ts` `allocateForItem`: for shared items, weights = `quantitiesMilli` values (clamped ≥ 0); if all zero keep today's zero result; else `allocateByQuantity(item.unitPriceMinor, weights)`. Line total stays `unitPriceMinor`.
  - `selectUnassignedItems`: drop the `!it.isShared` condition.
  - `useBillStore.ts`: `initialQuantitiesFor` and `toggleShared` use `MILLI` for "on". Extract the persist `migrate` to an exported `migrateBill(persisted: unknown, fromVersion: number)`; after the existing `< 2` conversion, when `fromVersion < 3` multiply every shared item's positive value to `MILLI` (v0/v1 path produces 0/1, so it flows through the same step). Bump `version` to 3.

- [ ] **Step 4: Run `npm test` — all PASS**

- [ ] **Step 5: Commit** `git commit -m "Split shared items by weight; store shared weights in milli"`

---

### Task 2: Flow actions in the store

**Files:**
- Modify: `src/store/useBillStore.ts`, `src/types.ts`
- Test: `test/flow-store.test.ts` (create)

**Interfaces:**
- Consumes: Task 1 milli weights.
- Produces (on `BillState`):
  - `step: Step` where `export type Step = 1 | 2 | 3 | 4` (in `src/types.ts`); `setStep(step: Step): void`; persisted.
  - `addPerson(name)` — unchanged signature; new person gets `MILLI` only on shared items where **every** existing person's value is > 0 (vacuously true when there are no people); otherwise 0. Not-shared items: 0.
  - `addPeopleFromText(text: string): { added: number; errors: string[] }` — split on `,` and newlines, trim, skip blanks, call `addPerson` for each, collect error messages. If the whole trimmed text matches `/^\d+$/` and is 1–50, add `Person 1`…`Person N`, skipping names that already exist and continuing the count.
  - `addItem({ name, unitPriceMinor, isShared = true })` — `isShared` becomes optional, default `true`.
  - `addScannedItems(items: { name: string; priceMinor: number }[]): { added: number }` — adds valid ones as shared items via the same rules as `addItem`.
  - `updateItem(itemId: ItemId, patch: { name?: string; unitPriceMinor?: number }): { ok: boolean; error?: string }` — same validation as `addItem` (non-empty name, non-zero finite price).
  - `resetWeights(itemId: ItemId): void` — every person with value > 0 set to `MILLI`.
  - Remove `pendingReceiptItems` and its five actions, and `PendingReceiptItem` from `src/types.ts`.
  - `clearAll()` also sets `step` to 1.

- [ ] **Step 1: Write failing tests in `test/flow-store.test.ts`**

```ts
it("scan first then people joins everyone", () => {
  addScannedItems([{ name: "Naan", priceMinor: 30000 }]); addPerson("A"); addPerson("B")
  expect(items[0].quantitiesMilli).toEqual({ [A]: MILLI, [B]: MILLI })
})
it("new person skips items with exceptions", () => {
  // A,B on item; toggle B off; add C → C is 0 on that item, MILLI on an all-in item
})
it("new person joins an all-in item with unequal weights at MILLI")
it("addPeopleFromText parses lists", () => {
  expect(addPeopleFromText("Priya, , priya,Rahul\nAmit")).toEqual({ added: 3, errors: ["priya is already on the bill."] })
})
it("addPeopleFromText adds numbered people", () => {
  addPerson("Person 1"); expect(addPeopleFromText("3").added).toBe(2) // Person 2, Person 3
})
it("updateItem validates and edits", () => { /* zero price → ok:false; rename → name changed */ })
it("resetWeights sets included people back to one share", () => { /* 2,0,1 → MILLI,0,MILLI */ })
it("clearAll returns to step 1")
```

Match the duplicate message to the existing `addPerson` error text (`${name} is already on the bill.`).

- [ ] **Step 2: Run `npx vitest run test/flow-store.test.ts` — FAIL**
- [ ] **Step 3: Implement the actions above; add `step` to `partialize`.** Remove the pending-receipt code. (`ReceiptScanner.tsx` will stop compiling; it is deleted in Task 8 — leave `npm run typecheck` for Task 8, keep `npm test` green by not importing removed actions in tests.)
- [ ] **Step 4: Run `npx vitest run test/flow-store.test.ts test/store.test.ts` — PASS**
- [ ] **Step 5: Commit** `git commit -m "Add flow actions: step, paste names, scanned items, edit item, reset weights"`

---

### Task 3: Share text for weighted lines and the whole bill

**Files:**
- Modify: `src/store/selectors.ts` (`PersonLine`), `src/lib/shareCard.ts` (`lineLabel`), `src/lib/share.ts`
- Test: `test/share.test.ts`

**Interfaces:**
- Produces:
  - `PersonLine` gains `totalWeightMilli: number` (sum of the item's values; for not-shared items, total quantity) and `isEqualSplit: boolean` (shared and every included person has the same weight).
  - `lineLabel(line)`: shared & not equal → `"2 of 4 shares · Kingfisher ×4"` (via `formatQty`); shared & equal → unchanged `"Name (shared)"`; others unchanged.
  - `buildGroupText(breakdowns: PersonBreakdown[], grandTotalMinor: number, currency: string, unassignedCount: number): string`
  - `shareGroupText(text: string, title: string): Promise<ShareOutcome>` — `navigator.share({ title, text })`, abort → `"cancelled"`, otherwise clipboard → `"copied"` (reuse the private `copyText`).

- [ ] **Step 1: Write failing tests**

```ts
it("labels uneven shared lines", () => {
  expect(lineLabel({ ...base, isShared: true, qtyMilli: 2000, totalWeightMilli: 4000, isEqualSplit: false }))
    .toBe("2 of 4 shares · Rice")
})
it("builds the group message", () => {
  // two people, INR
  const m = (v: number) => formatMoney(v, "INR")
  expect(buildGroupText(b, total, "INR", 0)).toBe(
    `Bill total: ${m(total)} · 2 people\nAyush ${m(b[0].totalMinor)}\nGanesh ${m(b[1].totalMinor)}`)
  // with unassignedCount 1, a last line "1 item isn't assigned to anyone yet." is appended
})
it("shareGroupText falls back to the clipboard", async () => {
  // navigator.share undefined; stub navigator.clipboard.writeText → expect "copied" and the text written
})
```

- [ ] **Step 2: Run `npx vitest run test/share.test.ts` — FAIL**
- [ ] **Step 3: Implement.** Group text format, exactly: line 1 `Bill total: {formatMoney(total)} · {n} {person|people}`; then one `{name} {formatMoney(personTotal)}` line per person in bill order; if `unassignedCount > 0`, a final line `{k} item{s} isn't|aren't assigned to anyone yet.`
- [ ] **Step 4: Run `npm test` — PASS**
- [ ] **Step 5: Commit** `git commit -m "Label uneven shares and build whole-bill share text"`

---

### Task 4: Step navigation and app menu

**Files:**
- Create: `src/components/flow/StepNav.tsx`, `src/components/flow/AppMenu.tsx`
- Test: `test/flow-nav.test.tsx`

**Interfaces:**
- Consumes: `step`, `setStep`, `clearAll` (Task 2); `useTheme` (`src/components/ThemeProvider.tsx`); `InstallButton`.
- Produces: `<StepNav />` — Back button (`aria-label="Back"`, hidden on step 1) and four dot buttons (`aria-label="Go to step {n}: {Snap|People|Items|Share}"`, `aria-current="step"` on the current one). `<AppMenu />` — icon button `aria-label="Menu"` opening a sheet (`src/components/ui/sheet.tsx`) with **New bill** (same `window.confirm` text as today's Header), theme toggle, `<InstallButton />`.

- [ ] **Step 1: Write failing tests** — clicking "Go to step 3: Items" sets `step` 3; Back on step 2 sets 1; New bill with `confirm` stubbed true clears people and sets step 1.
- [ ] **Step 2: Run `npx vitest run test/flow-nav.test.tsx` — FAIL**
- [ ] **Step 3: Implement both components.**
- [ ] **Step 4: Run — PASS**
- [ ] **Step 5: Commit** `git commit -m "Add step navigation and app menu"`

---

### Task 5: Step 1 — Snap the receipt

**Files:**
- Create: `src/components/flow/SnapStep.tsx`
- Test: `test/snap-step.test.tsx`

**Interfaces:**
- Consumes: `parseReceipt`, `fileToResizedDataUrl` (`src/lib/api.ts`), `addScannedItems`, `setCurrency`, `isValidCurrency`, `toMinor`, `setStep`.
- Produces: `<SnapStep />`. Heading "Snap the receipt". Two file inputs: **Take photo** (`accept="image/*" capture="environment"`) and **Choose from photos** (`accept="image/*"`). Link button **Type items in instead** → `setStep(people.length ? 3 : 2)`. When items exist, a line "{n} items on this bill" with a **Continue** button → step 3.

- [ ] **Step 1: Write failing tests** (mock `@/lib/api` with `vi.mock`): a successful scan returning `{ items:[{name:"Naan",price:300}], currency:"INR" }` adds one shared item priced 30000 and moves to step 2 when there are no people, step 3 when there are; zero items → `toast.warning` and stays on step 1; rejected promise → stays on step 1.
- [ ] **Step 2: Run `npx vitest run test/snap-step.test.tsx` — FAIL**
- [ ] **Step 3: Implement**, reusing the scan logic from today's `ReceiptScanner.onPick` (currency detection, toasts, scanning spinner on both buttons).
- [ ] **Step 4: Run — PASS**
- [ ] **Step 5: Commit** `git commit -m "Add Snap step"`

---

### Task 6: Step 2 — Who was there?

**Files:**
- Create: `src/components/flow/PeopleStep.tsx`
- Test: `test/people-step.test.tsx`

**Interfaces:**
- Consumes: `addPeopleFromText`, `removePerson`, `renamePerson`, `setStep`.
- Produces: `<PeopleStep />`. Heading "Who was there?", sub "Type or paste names, separated by commas." Input labelled "Names"; Enter or an **Add** button calls `addPeopleFromText`, shows each error via `toast.error`, clears the input when `added > 0`. Chips with remove (`aria-label="Remove {name}"`) and tap-to-rename (inline input; empty keeps old name; a duplicate name shows the toast and keeps the old name). Hint "Just a number works too: 10". Primary **Next · {n} people**, disabled at 0 → step 3.

- [ ] **Step 1: Write failing tests**: pasting "A, B, C" + Enter shows three chips and "Next · 3 people"; Next with none is disabled; renaming to an existing name keeps the old one.
- [ ] **Step 2: Run — FAIL**
- [ ] **Step 3: Implement.** Add a duplicate check to `renamePerson` in the store returning `{ ok: boolean; error?: string }` (update its type in `BillState`).
- [ ] **Step 4: Run — PASS**
- [ ] **Step 5: Commit** `git commit -m "Add People step"`

---

### Task 7: Step 3 — Anyone skip something?

**Files:**
- Create: `src/components/flow/ItemsStep.tsx`, `src/components/flow/ItemPanel.tsx`, `src/components/flow/AddItemRow.tsx`, `src/components/flow/CurrencyChip.tsx`
- Test: `test/items-step.test.tsx`

**Interfaces:**
- Consumes: `toggleShared`, `setQuantityMilli`, `resetWeights`, `updateItem`, `removeItem`, `addItem`, `setCurrency`, `selectTotals`, `selectUnassignedItems`, `formatMoney`, `formatQty`, `MILLI`, `QTY_STEP_MILLI`.
- Produces:
  - `<ItemsStep />`: heading "Did anyone skip something?", sub "Everything is split between all {n}. Tap an item to take people off." `<CurrencyChip />` at top. One row per item (`<button aria-expanded>`): name, badge "Everyone" when all people > 0 else "{k} people" (or "Unassigned" when 0), price. One item open at a time, rendered as `<ItemPanel item={item} />`. `<AddItemRow />` at the end. Unassigned notice (reuse today's wording from `SummarySheet` `UnassignedNotice`). Primary **Done · see the split** → step 4.
  - `<ItemPanel />` for shared items: grid of people buttons (`aria-pressed`, `aria-label="{person} had {item}"`) toggling `MILLI`/0; editable name and price inputs (commit on blur via `updateItem`, toast on error); **Remove item**; **Not equal amounts?** toggle revealing per-person −/+ (step `QTY_STEP_MILLI`, min 0) and a decimal input, plus **Split equally again** (`resetWeights`). The −/+ view opens automatically if the item's included weights are already unequal.
  - Legacy not-shared items (`isShared === false`): same panel, but always shows the −/+ quantity view labelled "{price} each" and no "Not equal amounts?" or person toggle grid.
  - `<CurrencyChip />`: a `Select` with today's `COMMON_CURRENCIES` list (move the constant from `Header.tsx` to `src/lib/currency.ts` as an export).
  - `<AddItemRow />`: name + price inputs, **Add**; negative price allowed (discount); calls `addItem({ name, unitPriceMinor })`.

- [ ] **Step 1: Write failing tests**:
  - opening an item and tapping a person takes them off and the badge reads "{n-1} people";
  - "Not equal amounts?" then + on one person gives them 2 shares and the row's people amounts change to 2:1:… (assert via `selectTotals`);
  - "Split equally again" restores equal weights;
  - editing the price to 0 shows an error toast and keeps the old price;
  - adding "Coupon" at −100 creates a discount item including everyone;
  - shows the unassigned warning when everyone is taken off an item;
  - a legacy not-shared item shows "each" and a quantity stepper.
- [ ] **Step 2: Run `npx vitest run test/items-step.test.tsx` — FAIL**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run — PASS**
- [ ] **Step 5: Commit** `git commit -m "Add Items step with skips, uneven shares, edit and add"`

---

### Task 8: Step 4, new App shell, remove the old screens

**Files:**
- Create: `src/components/flow/ShareStep.tsx`
- Modify: `src/App.tsx`, `README.md` (Features, Project layout, Sharing sections)
- Delete: `src/components/Header.tsx`, `PeopleEditor.tsx`, `ItemEditor.tsx`, `ReceiptScanner.tsx`, `BillTableDesktop.tsx`, `BillCardsMobile.tsx`, `ItemControls.tsx`, `SummarySheet.tsx`, `src/components/ui/tabs.tsx` and `table.tsx` if unused; `test/quantity-ux.test.tsx`
- Modify test: `test/BillTable.xss.test.tsx` → rename to `test/xss.test.tsx`, rendering `ItemsStep` (with the item open) and `ShareStep` (with a row expanded)
- Test: `test/share-step.test.tsx`

**Interfaces:**
- Consumes: `selectTotals`, `selectBreakdown`, `selectUnassignedItems`, `buildGroupText`, `shareGroupText`, `sharePersonCard`, `copyPersonText`, `lineLabel`, `StepNav`, `AppMenu`, all step components.
- Produces:
  - `<ShareStep />`: "{n} people" and the grand total; one expandable row per person (`aria-expanded`) with total; expanded shows breakdown lines via `lineLabel` plus **Share** (`sharePersonCard`) and **Copy text** (`copyPersonText`) with today's toasts; unassigned notice; primary **Share with group** calling `shareGroupText(buildGroupText(...), "Bill total")`, toast "Copied the bill summary to the clipboard." on `"copied"`.
  - `App`: `<Toaster />`, a slim top bar (`StepNav` left, `AppMenu` right), and the current step component in `<main className="mx-auto w-full max-w-xl px-4 pb-28">`; step primary buttons sit in a sticky bottom bar inside each step.

- [ ] **Step 1: Write failing tests** in `test/share-step.test.tsx`: renders each person's total from `selectTotals`; expanding a row shows its lines; **Share with group** with `navigator.share` stubbed calls it once with text equal to `buildGroupText(...)`.
- [ ] **Step 2: Run — FAIL**
- [ ] **Step 3: Implement `ShareStep`, rewrite `App.tsx`, delete the old components and `quantity-ux` test, port the XSS test.**
- [ ] **Step 4: Run `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` — all succeed**
- [ ] **Step 5: Manual check** — `npm run dev:vite`, open at 390×844 and 1280×800 with Playwright; walk: type items in → paste 3 names → take one person off an item → set 2:1 on another → share with group (clipboard fallback). Screenshot each step for the summary.
- [ ] **Step 6: Update README** sections named above to describe the four steps and whole-bill sharing.
- [ ] **Step 7: Commit** `git commit -m "Replace screens with the four-step flow and whole-bill sharing"`
