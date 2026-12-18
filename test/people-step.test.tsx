import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import { toast } from "sonner"
import { PeopleStep } from "@/components/flow/PeopleStep"
import { useBillStore } from "@/store/useBillStore"

const reset = () =>
  useBillStore.setState({ people: [], items: [], currency: "INR", step: 2 })

const names = () => useBillStore.getState().people.map((p) => p.name)

describe("PeopleStep", () => {
  beforeEach(reset)
  afterEach(() => vi.restoreAllMocks())

  it("adds a pasted list on Enter", () => {
    render(<PeopleStep />)
    const input = screen.getByLabelText("Names")
    fireEvent.change(input, { target: { value: "A, B, C" } })
    fireEvent.keyDown(input, { key: "Enter" })
    expect(names()).toEqual(["A", "B", "C"])
    expect((input as HTMLInputElement).value).toBe("")
    expect(screen.getByRole("button", { name: "Next · 3 people" })).toBeEnabled()
  })

  it("shows an error for a duplicate", () => {
    const error = vi.spyOn(toast, "error")
    render(<PeopleStep />)
    const input = screen.getByLabelText("Names")
    fireEvent.change(input, { target: { value: "A, a" } })
    fireEvent.click(screen.getByRole("button", { name: "Add" }))
    expect(error).toHaveBeenCalledWith("a is already on the bill.")
  })

  it("disables Next until someone is added", () => {
    render(<PeopleStep />)
    expect(screen.getByRole("button", { name: "Next · 0 people" })).toBeDisabled()
  })

  it("Next goes to Items", () => {
    useBillStore.getState().addPerson("A")
    render(<PeopleStep />)
    fireEvent.click(screen.getByRole("button", { name: "Next · 1 person" }))
    expect(useBillStore.getState().step).toBe(3)
  })

  it("removes a person", () => {
    useBillStore.getState().addPerson("A")
    render(<PeopleStep />)
    fireEvent.click(screen.getByRole("button", { name: "Remove A" }))
    expect(names()).toEqual([])
  })

  it("renames a person, keeping the old name on a duplicate", () => {
    const error = vi.spyOn(toast, "error")
    useBillStore.getState().addPeopleFromText("Priya, Rahul")
    render(<PeopleStep />)
    fireEvent.click(screen.getByRole("button", { name: "Rename Priya" }))
    const edit = screen.getByLabelText("New name for Priya")
    fireEvent.change(edit, { target: { value: "rahul" } })
    fireEvent.keyDown(edit, { key: "Enter" })
    expect(names()).toEqual(["Priya", "Rahul"])
    expect(error).toHaveBeenCalledWith("rahul is already on the bill.")

    fireEvent.click(screen.getByRole("button", { name: "Rename Priya" }))
    const again = screen.getByLabelText("New name for Priya")
    fireEvent.change(again, { target: { value: "Priya S" } })
    fireEvent.blur(again)
    expect(names()).toEqual(["Priya S", "Rahul"])
  })

  it("renamePerson in the store rejects duplicates and keeps blanks unchanged", () => {
    useBillStore.getState().addPeopleFromText("A, B")
    const [a] = useBillStore.getState().people
    expect(useBillStore.getState().renamePerson(a!.id, "b")).toEqual({
      ok: false,
      error: "b is already on the bill.",
    })
    expect(useBillStore.getState().renamePerson(a!.id, "  ")).toEqual({ ok: true })
    expect(names()).toEqual(["A", "B"])
  })
})
