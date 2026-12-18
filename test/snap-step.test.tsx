import { beforeEach, describe, expect, it, vi } from "vitest"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { toast } from "sonner"
import { useBillStore } from "@/store/useBillStore"
import { MILLI } from "@/lib/quantity"

vi.mock("@/lib/api", () => ({
  fileToResizedDataUrl: vi.fn().mockResolvedValue("data:image/jpeg;base64,AAA"),
  parseReceipt: vi.fn(),
}))

import { parseReceipt } from "@/lib/api"
import { SnapStep } from "@/components/flow/SnapStep"

const reset = () =>
  useBillStore.setState({ people: [], items: [], currency: "INR", step: 1 })

const pick = () => {
  const input = screen.getByLabelText("Take photo")
  fireEvent.change(input, { target: { files: [new File(["x"], "r.jpg", { type: "image/jpeg" })] } })
}

describe("SnapStep", () => {
  beforeEach(() => {
    reset()
    vi.mocked(parseReceipt).mockReset()
  })

  it("adds scanned items for everyone and moves to People when nobody is added yet", async () => {
    vi.mocked(parseReceipt).mockResolvedValue({
      items: [{ name: "Naan", price: 300 }],
      currency: "INR",
    } as Awaited<ReturnType<typeof parseReceipt>>)
    render(<SnapStep />)
    pick()
    await waitFor(() => expect(useBillStore.getState().step).toBe(2))
    const [naan] = useBillStore.getState().items
    expect(naan).toMatchObject({ name: "Naan", unitPriceMinor: 30000, isShared: true })
  })

  it("moves to Items when people already exist", async () => {
    useBillStore.getState().addPerson("A")
    vi.mocked(parseReceipt).mockResolvedValue({
      items: [{ name: "Naan", price: 300 }],
      currency: null,
    } as Awaited<ReturnType<typeof parseReceipt>>)
    render(<SnapStep />)
    pick()
    await waitFor(() => expect(useBillStore.getState().step).toBe(3))
    expect(Object.values(useBillStore.getState().items[0]!.quantitiesMilli)).toEqual([MILLI])
  })

  it("warns and stays when nothing is found", async () => {
    const warn = vi.spyOn(toast, "warning")
    vi.mocked(parseReceipt).mockResolvedValue({ items: [], currency: null, model: "m" } as Awaited<
      ReturnType<typeof parseReceipt>
    >)
    render(<SnapStep />)
    pick()
    await waitFor(() => expect(warn).toHaveBeenCalled())
    expect(useBillStore.getState().step).toBe(1)
  })

  it("stays on Snap when the scan fails", async () => {
    const error = vi.spyOn(toast, "error")
    vi.mocked(parseReceipt).mockRejectedValue(new Error("Scan failed"))
    render(<SnapStep />)
    pick()
    await waitFor(() => expect(error).toHaveBeenCalledWith("Scan failed"))
    expect(useBillStore.getState().step).toBe(1)
  })

  it("lets you type items in instead", () => {
    render(<SnapStep />)
    fireEvent.click(screen.getByRole("button", { name: "Type items in instead" }))
    expect(useBillStore.getState().step).toBe(2)
  })

  it("offers to continue when the bill already has items", () => {
    useBillStore.getState().addItem({ name: "Tea", unitPriceMinor: 100 })
    render(<SnapStep />)
    expect(screen.getByText("1 item on this bill")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Continue" }))
    expect(useBillStore.getState().step).toBe(2)
    act(() => {
      useBillStore.getState().addPerson("A")
      useBillStore.getState().setStep(1)
    })
    fireEvent.click(screen.getByRole("button", { name: "Continue" }))
    expect(useBillStore.getState().step).toBe(3)
  })
})
