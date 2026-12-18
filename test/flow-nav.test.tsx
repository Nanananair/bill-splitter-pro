import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import { StepNav } from "@/components/flow/StepNav"
import { AppMenu } from "@/components/flow/AppMenu"
import { ThemeProvider } from "@/components/ThemeProvider"
import { useBillStore } from "@/store/useBillStore"

const reset = () =>
  useBillStore.setState({ people: [], items: [], currency: "INR", step: 1 })

describe("StepNav", () => {
  beforeEach(reset)

  it("jumps to a step from its dot", () => {
    render(<StepNav />)
    fireEvent.click(screen.getByRole("button", { name: "Go to step 3: Items" }))
    expect(useBillStore.getState().step).toBe(3)
    expect(screen.getByRole("button", { name: "Go to step 3: Items" })).toHaveAttribute(
      "aria-current",
      "step",
    )
  })

  it("goes back one step, and has no Back on step 1", () => {
    render(<StepNav />)
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Go to step 2: People" }))
    fireEvent.click(screen.getByRole("button", { name: "Back" }))
    expect(useBillStore.getState().step).toBe(1)
  })
})

describe("AppMenu", () => {
  beforeEach(reset)
  afterEach(() => vi.restoreAllMocks())

  it("starts a new bill after confirming", () => {
    useBillStore.getState().addPerson("A")
    useBillStore.getState().setStep(4)
    vi.spyOn(window, "confirm").mockReturnValue(true)
    render(
      <ThemeProvider>
        <AppMenu />
      </ThemeProvider>,
    )
    fireEvent.click(screen.getByRole("button", { name: "Menu" }))
    fireEvent.click(screen.getByRole("button", { name: "New bill" }))
    expect(useBillStore.getState().people).toEqual([])
    expect(useBillStore.getState().step).toBe(1)
  })

  it("keeps the bill when the confirm is cancelled", () => {
    useBillStore.getState().addPerson("A")
    vi.spyOn(window, "confirm").mockReturnValue(false)
    render(
      <ThemeProvider>
        <AppMenu />
      </ThemeProvider>,
    )
    fireEvent.click(screen.getByRole("button", { name: "Menu" }))
    fireEvent.click(screen.getByRole("button", { name: "New bill" }))
    expect(useBillStore.getState().people).toHaveLength(1)
  })
})
