import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ItemsStep } from "@/components/flow/ItemsStep"
import { ShareStep } from "@/components/flow/ShareStep"
import { useBillStore } from "@/store/useBillStore"

const NASTY_NAME = '<img src=x onerror=alert(1)>'
const NASTY_ITEM = "x'); alert(1); //"

const seed = () => {
  useBillStore.setState({
    people: [
      { id: "p1", name: NASTY_NAME },
      { id: "p2", name: "Bob" },
    ],
    items: [
      {
        id: "i1",
        name: NASTY_ITEM,
        unitPriceMinor: 500,
        isShared: false,
        quantitiesMilli: { p1: 1000, p2: 1000 },
      },
    ],
    currency: "USD",
    step: 1,
  })
}

describe("XSS regression — bill views never execute injected payloads", () => {
  beforeEach(() => {
    seed()
    vi.spyOn(window, "alert").mockImplementation(() => {
      throw new Error("alert was fired")
    })
  })

  it("the items step renders names as inert text", () => {
    const { container } = render(<ItemsStep />)
    fireEvent.click(screen.getAllByRole("button", { expanded: false })[0]!)
    expect(container.querySelectorAll("img").length).toBe(0)
    expect(container.querySelectorAll("script").length).toBe(0)
    // Literal payload must appear as visible text, not as a parsed tag.
    expect(screen.getAllByText(NASTY_NAME).length).toBeGreaterThan(0)
    expect(screen.getAllByDisplayValue(NASTY_ITEM).length).toBeGreaterThan(0)
    expect(window.alert).not.toHaveBeenCalled()
  })

  it("the share step renders names as inert text", () => {
    const { container } = render(<ShareStep />)
    for (const b of screen.getAllByRole("button", { expanded: false })) fireEvent.click(b)
    expect(container.querySelectorAll("img").length).toBe(0)
    expect(container.querySelectorAll("script").length).toBe(0)
    expect(screen.getAllByText(NASTY_NAME).length).toBeGreaterThan(0)
    expect(screen.getAllByText(new RegExp(NASTY_ITEM.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))).length).toBeGreaterThan(0)
    expect(window.alert).not.toHaveBeenCalled()
  })
})
