import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { ShareStep } from "@/components/flow/ShareStep"
import { useBillStore } from "@/store/useBillStore"
import { selectBreakdown, selectTotals, selectUnassignedItems } from "@/store/selectors"
import { buildGroupText } from "@/lib/share"
import { formatMoney } from "@/lib/money"

const reset = () =>
  useBillStore.setState({ people: [], items: [], currency: "INR", step: 4 })

const st = () => useBillStore.getState()

function seed() {
  st().addPeopleFromText("Priya, Rahul")
  st().addItem({ name: "Beer", unitPriceMinor: 100000 })
  st().addItem({ name: "Dal", unitPriceMinor: 45000 })
  st().toggleShared(st().items[0]!.id, st().people[0]!.id, false)
}

describe("ShareStep", () => {
  const original = (navigator as unknown as { share?: unknown }).share
  beforeEach(reset)
  afterEach(() => {
    Object.defineProperty(navigator, "share", { value: original, configurable: true })
    vi.restoreAllMocks()
  })

  it("shows the total and each person's amount", () => {
    seed()
    render(<ShareStep />)
    const totals = selectTotals(st())
    expect(screen.getByText(formatMoney(totals.grandTotalMinor, "INR"))).toBeInTheDocument()
    for (const p of st().people) {
      expect(
        screen.getByRole("button", {
          name: `${p.name}, ${formatMoney(totals.perPersonMinor[p.id]!, "INR")}`,
        }),
      ).toBeInTheDocument()
    }
  })

  it("expands a person to show their lines", () => {
    seed()
    render(<ShareStep />)
    const priya = screen.getByRole("button", { name: /^Priya,/ })
    fireEvent.click(priya)
    expect(priya).toHaveAttribute("aria-expanded", "true")
    expect(screen.getByText("Dal (shared)")).toBeInTheDocument()
    expect(screen.queryByText("Beer (shared)")).toBeNull()
    expect(screen.getByRole("button", { name: "Share Priya's summary" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Copy Priya's summary as text" })).toBeInTheDocument()
  })

  it("shares the whole bill in one message", async () => {
    seed()
    const share = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "share", { value: share, configurable: true })
    render(<ShareStep />)
    fireEvent.click(screen.getByRole("button", { name: "Share with group" }))
    const s = st()
    const expected = buildGroupText(
      selectBreakdown(s),
      selectTotals(s).grandTotalMinor,
      "INR",
      selectUnassignedItems(s).length,
    )
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1))
    expect(share).toHaveBeenCalledWith({ title: "Bill total", text: expected })
  })

  it("shows the unassigned warning", () => {
    seed()
    st().toggleShared(st().items[1]!.id, st().people[0]!.id, false)
    st().toggleShared(st().items[1]!.id, st().people[1]!.id, false)
    render(<ShareStep />)
    expect(screen.getByText(/1 item is unassigned/)).toBeInTheDocument()
  })
})
