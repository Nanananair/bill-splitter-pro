import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import { toast } from "sonner"
import { ItemsStep } from "@/components/flow/ItemsStep"
import { useBillStore } from "@/store/useBillStore"
import { selectTotals } from "@/store/selectors"
import { MILLI } from "@/lib/quantity"
import { formatMoney } from "@/lib/money"

const reset = () =>
  useBillStore.setState({ people: [], items: [], currency: "INR", step: 3 })

const st = () => useBillStore.getState()

function seed() {
  st().addPeopleFromText("A, B, C")
  st().addItem({ name: "Beer", unitPriceMinor: 100000 })
  st().addItem({ name: "Rice", unitPriceMinor: 30000 })
}

const row = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name},`) })

describe("ItemsStep", () => {
  beforeEach(reset)
  afterEach(() => vi.restoreAllMocks())

  it("shows everyone by default and takes a person off", () => {
    seed()
    render(<ItemsStep />)
    expect(row("Beer")).toHaveAccessibleName(/Everyone/)
    fireEvent.click(row("Beer"))
    expect(row("Beer")).toHaveAttribute("aria-expanded", "true")
    fireEvent.click(screen.getByRole("button", { name: "B had Beer" }))
    expect(screen.getByRole("button", { name: "B had Beer" })).toHaveAttribute("aria-pressed", "false")
    expect(row("Beer")).toHaveAccessibleName(/2 people/)
  })

  it("splits unevenly with Not equal amounts", () => {
    seed()
    render(<ItemsStep />)
    fireEvent.click(row("Beer"))
    fireEvent.click(screen.getByRole("button", { name: "Not equal amounts?" }))
    fireEvent.click(screen.getByRole("button", { name: "More for A" }))
    const [a, b, c] = st().people.map((p) => p.id)
    const beer = selectTotals(st()).perItem[0]!
    expect(beer.perPersonMinor).toEqual({ [a!]: 50000, [b!]: 25000, [c!]: 25000 })
    expect(screen.getByLabelText("A's shares")).toHaveValue(2)
  })

  it("Split equally again restores equal weights", () => {
    seed()
    const beerId = st().items[0]!.id
    st().setQuantityMilli(beerId, st().people[0]!.id, 3 * MILLI)
    render(<ItemsStep />)
    fireEvent.click(row("Beer"))
    // Unequal weights open the amounts view by themselves.
    fireEvent.click(screen.getByRole("button", { name: "Split equally again" }))
    expect(Object.values(st().items[0]!.quantitiesMilli)).toEqual([MILLI, MILLI, MILLI])
  })

  it("rejects a zero price and keeps the old one", () => {
    const error = vi.spyOn(toast, "error")
    seed()
    render(<ItemsStep />)
    fireEvent.click(row("Rice"))
    const price = screen.getByLabelText("Price")
    fireEvent.change(price, { target: { value: "0" } })
    fireEvent.blur(price)
    expect(error).toHaveBeenCalledWith("Price cannot be zero.")
    expect(st().items[1]!.unitPriceMinor).toBe(30000)
  })

  it("renames an item", () => {
    seed()
    render(<ItemsStep />)
    fireEvent.click(row("Rice"))
    const name = screen.getByLabelText("Item name")
    fireEvent.change(name, { target: { value: "Jeera rice" } })
    fireEvent.blur(name)
    expect(st().items[1]!.name).toBe("Jeera rice")
  })

  it("removes an item", () => {
    seed()
    render(<ItemsStep />)
    fireEvent.click(row("Rice"))
    fireEvent.click(screen.getByRole("button", { name: "Remove item" }))
    expect(st().items.map((i) => i.name)).toEqual(["Beer"])
  })

  it("adds a discount item for everyone", () => {
    seed()
    render(<ItemsStep />)
    fireEvent.change(screen.getByLabelText("New item name"), { target: { value: "Coupon" } })
    fireEvent.change(screen.getByLabelText("New item price"), { target: { value: "-100" } })
    fireEvent.click(screen.getByRole("button", { name: "Add item" }))
    const coupon = st().items[2]!
    expect(coupon).toMatchObject({ name: "Coupon", unitPriceMinor: -10000, isShared: true })
    expect(Object.values(coupon.quantitiesMilli)).toEqual([MILLI, MILLI, MILLI])
  })

  it("shows the unassigned warning when everyone is taken off an item", () => {
    seed()
    render(<ItemsStep />)
    fireEvent.click(row("Rice"))
    for (const n of ["A", "B", "C"]) {
      fireEvent.click(screen.getByRole("button", { name: `${n} had Rice` }))
    }
    expect(row("Rice")).toHaveAccessibleName(/Unassigned/)
    expect(screen.getByText(/1 item is unassigned/)).toBeInTheDocument()
  })

  it.each(["100", "-100"])("Discount toggle adds %s as a negative price, then resets", (typed) => {
    seed()
    render(<ItemsStep />)
    const toggle = screen.getByRole("button", { name: "Discount" })
    expect(toggle).toHaveAttribute("aria-pressed", "false")
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute("aria-pressed", "true")
    fireEvent.change(screen.getByLabelText("New item name"), { target: { value: "Coupon" } })
    fireEvent.change(screen.getByLabelText("New item price"), { target: { value: typed } })
    fireEvent.click(screen.getByRole("button", { name: "Add item" }))
    expect(st().items[2]).toMatchObject({ name: "Coupon", unitPriceMinor: -10000 })
    expect(toggle).toHaveAttribute("aria-pressed", "false")
  })

  it("keeps a discount a discount when its price is retyped without a minus", () => {
    seed()
    st().addItem({ name: "Coupon", unitPriceMinor: -10000 })
    render(<ItemsStep />)
    fireEvent.click(row("Coupon"))
    expect(screen.getByRole("button", { name: "Discount: Coupon" })).toHaveAttribute("aria-pressed", "true")
    const price = screen.getByLabelText("Price")
    expect(price).toHaveValue(100)
    for (const [typed, minor] of [["80", -8000], ["-60", -6000], ["-60", -6000]] as const) {
      fireEvent.change(price, { target: { value: typed } })
      fireEvent.blur(price)
      expect(st().items[2]!.unitPriceMinor).toBe(minor)
      expect(price).toHaveValue(Math.abs(minor) / 100)
    }
  })

  it("turns an item into a discount and back, using a price still being typed", () => {
    seed()
    render(<ItemsStep />)
    fireEvent.click(row("Rice"))
    const toggle = screen.getByRole("button", { name: "Discount: Rice" })
    // iOS doesn't blur the field when a button is tapped.
    fireEvent.change(screen.getByLabelText("Price"), { target: { value: "50" } })
    fireEvent.click(toggle)
    expect(st().items[1]!.unitPriceMinor).toBe(-5000)
    expect(toggle).toHaveAttribute("aria-pressed", "true")
    fireEvent.click(toggle)
    expect(st().items[1]!.unitPriceMinor).toBe(5000)
  })

  it("Clear all takes everyone off, then people can be tapped back on", () => {
    seed()
    render(<ItemsStep />)
    fireEvent.click(row("Beer"))
    fireEvent.click(screen.getByRole("button", { name: "Clear all" }))
    expect(row("Beer")).toHaveAccessibleName(/Unassigned/)
    expect(screen.getByRole("button", { name: "Clear all" })).toBeDisabled()
    fireEvent.click(screen.getByRole("button", { name: "B had Beer" }))
    expect(Object.values(st().items[0]!.quantitiesMilli)).toEqual([0, MILLI, 0])
    // Other items are untouched.
    expect(row("Rice")).toHaveAccessibleName(/Everyone/)
  })

  it("Select all puts everyone back on", () => {
    seed()
    render(<ItemsStep />)
    fireEvent.click(row("Beer"))
    expect(screen.getByRole("button", { name: "Select all" })).toBeDisabled()
    fireEvent.click(screen.getByRole("button", { name: "A had Beer" }))
    fireEvent.click(screen.getByRole("button", { name: "Select all" }))
    expect(row("Beer")).toHaveAccessibleName(/Everyone/)
    expect(Object.values(st().items[0]!.quantitiesMilli)).toEqual([MILLI, MILLI, MILLI])
  })

  it("shows an unassigned item's own price on its row", () => {
    seed()
    for (const p of st().people) st().toggleShared(st().items[1]!.id, p.id, false)
    render(<ItemsStep />)
    expect(row("Rice")).toHaveAccessibleName(`Rice, Unassigned, ${formatMoney(30000, "INR")}`)
  })

  it("shows a legacy quantity item with a per-unit stepper", () => {
    st().addPeopleFromText("A, B")
    st().addItem({ name: "Chai", unitPriceMinor: 2000, isShared: false })
    render(<ItemsStep />)
    fireEvent.click(row("Chai"))
    expect(screen.getByText(`${formatMoney(2000, "INR")} each`)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Not equal amounts?" })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "More for A" }))
    expect(selectTotals(st()).grandTotalMinor).toBe(2000)
  })

  it("Done goes to Share", () => {
    seed()
    render(<ItemsStep />)
    fireEvent.click(screen.getByRole("button", { name: "Done · see the split" }))
    expect(st().step).toBe(4)
  })
})
