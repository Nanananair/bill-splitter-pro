import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useBillStore } from "@/store/useBillStore"
import { selectBreakdown, selectTotals } from "@/store/selectors"
import type { PersonBreakdown } from "@/store/selectors"
import { buildGroupText, buildPersonText, shareGroupText } from "@/lib/share"
import { formatMoney } from "@/lib/money"
import { lineLabel } from "@/lib/shareCard"
import { MILLI } from "@/lib/quantity"

const reset = () =>
  useBillStore.setState({ people: [], items: [], currency: "INR", step: 1 })

/** Builds the bill from the screenshot in miniature. */
function seed() {
  const s = useBillStore.getState()
  s.addPerson("Ayush")
  s.addPerson("Ganesh")
  s.addItem({ name: "Mixed Fried Rice", unitPriceMinor: 45900, isShared: false })
  s.addItem({ name: "Paneer Tikka", unitPriceMinor: 40000, isShared: true })
  s.addItem({ name: "Coupon", unitPriceMinor: -10000, isShared: true })

  const [rice] = useBillStore.getState().items
  const ayush = useBillStore.getState().people[0]!.id
  useBillStore.getState().setQuantityMilli(rice!.id, ayush, 2 * MILLI)
}

describe("lineLabel", () => {
  it("prefixes a quantity only when it is not exactly one", () => {
    const base = { itemId: "i", name: "Rice", isShared: false, isDiscount: false, shareMinor: 100, totalWeightMilli: 3 * MILLI, isEqualSplit: false }
    expect(lineLabel({ ...base, qtyMilli: MILLI })).toBe("Rice")
    expect(lineLabel({ ...base, qtyMilli: 2 * MILLI })).toBe("2 × Rice")
    expect(lineLabel({ ...base, qtyMilli: 500 })).toBe("0.5 × Rice")
  })

  it("tags shared and discount lines, never with a quantity", () => {
    expect(
      lineLabel({
        itemId: "i", name: "Bread", qtyMilli: MILLI,
        isShared: true, isDiscount: false, shareMinor: 100,
        totalWeightMilli: 2 * MILLI, isEqualSplit: true,
      }),
    ).toBe("Bread (shared)")
    expect(
      lineLabel({
        itemId: "i", name: "Coupon", qtyMilli: MILLI,
        isShared: true, isDiscount: true, shareMinor: -100,
        totalWeightMilli: 2 * MILLI, isEqualSplit: true,
      }),
    ).toBe("Coupon (shared)")
  })
})

describe("uneven shared lines", () => {
  beforeEach(reset)

  it("labels uneven shared lines", () => {
    const base = {
      itemId: "i", name: "Kingfisher ×4", isShared: true, isDiscount: false,
      shareMinor: 100, totalWeightMilli: 4 * MILLI, isEqualSplit: false,
    }
    expect(lineLabel({ ...base, qtyMilli: 2 * MILLI })).toBe("2 of 4 shares · Kingfisher ×4")
    expect(lineLabel({ ...base, qtyMilli: 500, totalWeightMilli: 2500 })).toBe(
      "0.5 of 2.5 shares · Kingfisher ×4",
    )
  })

  it("selectBreakdown reports the item's total weight and whether it is equal", () => {
    const s = useBillStore.getState()
    s.addPerson("A")
    s.addPerson("B")
    s.addItem({ name: "Beer", unitPriceMinor: 1000 })
    s.addItem({ name: "Rice", unitPriceMinor: 500 })
    const beerId = useBillStore.getState().items[0]!.id
    useBillStore.getState().setQuantityMilli(beerId, useBillStore.getState().people[0]!.id, 3 * MILLI)
    const [a] = selectBreakdown(useBillStore.getState()) as [PersonBreakdown]
    expect(a.lines.map((l) => [l.name, l.totalWeightMilli, l.isEqualSplit])).toEqual([
      ["Beer", 4 * MILLI, false],
      ["Rice", 2 * MILLI, true],
    ])
    expect(lineLabel(a.lines[0]!)).toBe("3 of 4 shares · Beer")
    expect(lineLabel(a.lines[1]!)).toBe("Rice (shared)")
  })
})

describe("buildGroupText", () => {
  beforeEach(reset)

  it("builds the group message", () => {
    seed()
    const state = useBillStore.getState()
    const b = selectBreakdown(state) as [PersonBreakdown, PersonBreakdown]
    const total = selectTotals(state).grandTotalMinor
    const m = (v: number) => formatMoney(v, "INR")
    expect(buildGroupText(b, total, "INR", 0)).toBe(
      `Bill total: ${m(total)} · 2 people\nAyush ${m(b[0].totalMinor)}\nGanesh ${m(b[1].totalMinor)}`,
    )
  })

  it("notes unassigned items and uses the singular for one person", () => {
    const s = useBillStore.getState()
    s.addPerson("Solo")
    s.addItem({ name: "Tea", unitPriceMinor: 100 })
    const b = selectBreakdown(useBillStore.getState())
    expect(buildGroupText(b, 100, "INR", 1)).toBe(
      "Bill total: ₹1.00 · 1 person\nSolo ₹1.00\n1 item isn't assigned to anyone yet.",
    )
    expect(buildGroupText(b, 100, "INR", 2).endsWith("2 items aren't assigned to anyone yet.")).toBe(true)
  })
})

describe("shareGroupText", () => {
  const nav = navigator as unknown as { share?: unknown; clipboard?: unknown }
  const original = { share: nav.share, clipboard: nav.clipboard }
  afterEach(() => {
    Object.defineProperty(navigator, "share", { value: original.share, configurable: true })
    Object.defineProperty(navigator, "clipboard", { value: original.clipboard, configurable: true })
  })

  it("shareGroupText falls back to the clipboard", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true })
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
    await expect(shareGroupText("hello", "Bill total")).resolves.toBe("copied")
    expect(writeText).toHaveBeenCalledWith("hello")
  })

  it("uses the share sheet when available and reports a cancel", async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "share", { value: share, configurable: true })
    await expect(shareGroupText("hello", "Bill total")).resolves.toBe("shared-text")
    expect(share).toHaveBeenCalledWith({ title: "Bill total", text: "hello" })
    share.mockRejectedValueOnce(Object.assign(new Error("x"), { name: "AbortError" }))
    await expect(shareGroupText("hello", "Bill total")).resolves.toBe("cancelled")
  })
})

describe("buildPersonText", () => {
  beforeEach(reset)

  it("renders an itemised, WhatsApp-ready summary", () => {
    seed()
    const [ayush, ganesh] = selectBreakdown(useBillStore.getState()) as [
      PersonBreakdown,
      PersonBreakdown,
    ]

    expect(buildPersonText(ayush, "INR")).toBe(
      [
        "Ayush — ₹1,068.00",
        "",
        "2 × Mixed Fried Rice: ₹918.00",
        "Paneer Tikka (shared): ₹200.00",
        "Coupon (shared): -₹50.00",
        "",
        "Total: ₹1,068.00",
      ].join("\n"),
    )

    // Ganesh had no rice, so it never appears in his message.
    expect(buildPersonText(ganesh, "INR")).not.toContain("Fried Rice")
    expect(buildPersonText(ganesh, "INR")).toContain("Total: ₹150.00")
  })

  it("stays coherent for someone who owes nothing", () => {
    const s = useBillStore.getState()
    s.addPerson("Ayush")
    s.addItem({ name: "Rice", unitPriceMinor: 45900, isShared: false })
    const [ayush] = selectBreakdown(useBillStore.getState()) as [PersonBreakdown]
    expect(ayush.lines).toHaveLength(0)
    expect(buildPersonText(ayush, "INR")).toBe("Ayush — ₹0.00\n\n\nTotal: ₹0.00")
  })
})
