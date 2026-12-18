import { beforeEach, describe, expect, it } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import { App } from "@/App"
import { ThemeProvider } from "@/components/ThemeProvider"
import { useBillStore } from "@/store/useBillStore"

describe("App step changes", () => {
  beforeEach(() =>
    useBillStore.setState({ people: [], items: [], currency: "INR", step: 1 }),
  )

  it("moves focus to the new step's heading", () => {
    render(
      <ThemeProvider>
        <App />
      </ThemeProvider>,
    )
    fireEvent.click(screen.getByRole("button", { name: "Go to step 2: People" }))
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1, name: "Who was there?" }))
  })
})
