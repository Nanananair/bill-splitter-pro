import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { Toaster } from "sonner"
import { ShareStep } from "@/components/flow/ShareStep"
import { SharedBillPage } from "@/components/shared/SharedBillPage"
import { fromSharedBill, getBillLink, toSharedBill } from "@/lib/billLink"
import { selectBreakdown } from "@/store/selectors"
import { useBillStore } from "@/store/useBillStore"
import { formatMoney } from "@/lib/money"
import { MILLI } from "@/lib/quantity"
import { parseSharedBill } from "../api/_lib/sharedBill"

const ID = "abcdefghijklmnopqrstuv"
const LINK = `${window.location.origin}/b/${ID}`
const st = () => useBillStore.getState()
const fetchMock = vi.fn()
const reply = (status: number, body: unknown) =>
  ({ ok: status < 400, status, json: async () => body }) as Response

/** Uneven shares, a legacy quantity item, a discount, a skip and an odd split. */
function seed() {
  st().addPeopleFromText("Priya, Rahul, Dev")
  st().addItem({ name: "Beer", unitPriceMinor: 100000 })
  st().addItem({ name: "Dal", unitPriceMinor: 10001 })
  st().addItem({ name: "Chai", unitPriceMinor: 2000, isShared: false })
  st().addItem({ name: "Coupon", unitPriceMinor: -5000 })
  const [priya, rahul] = st().people.map((p) => p.id)
  const [beer, , chai] = st().items.map((i) => i.id)
  st().toggleShared(beer!, priya!, false)
  st().setQuantityMilli(beer!, rahul!, 2 * MILLI)
  st().setQuantityMilli(chai!, priya!, 1.5 * MILLI)
}

const setNav = (key: "share" | "clipboard", value: unknown) =>
  Object.defineProperty(navigator, key, { value, configurable: true })

beforeEach(() => {
  useBillStore.setState({ people: [], items: [], currency: "INR", step: 4 })
  fetchMock.mockReset().mockImplementation(async () => reply(201, { id: ID }))
  vi.stubGlobal("fetch", fetchMock)
  vi.stubGlobal("scrollTo", vi.fn())
  window.history.replaceState(null, "", "/")
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  setNav("share", undefined)
  setNav("clipboard", undefined)
})

describe("shared bill snapshot", () => {
  it("gives everyone the same lines and amounts as the live bill", () => {
    seed()
    const wire = parseSharedBill(JSON.parse(JSON.stringify(toSharedBill(st()))))
    const view = (b: ReturnType<typeof selectBreakdown>) =>
      b.map((x) => [x.person.name, x.totalMinor, x.lines.map(({ itemId: _, ...l }) => l)])
    expect(view(selectBreakdown(fromSharedBill(wire!)))).toEqual(view(selectBreakdown(st())))
  })
})

describe("getBillLink", () => {
  it("reuses the link until the bill changes", async () => {
    seed()
    expect((await getBillLink(st())).link).toBe(LINK)
    expect((await getBillLink(st())).link).toBe(LINK)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    st().addItem({ name: "Rice", unitPriceMinor: 100 })
    await getBillLink(st())
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it("gives up on a slow save, which then serves the next try", async () => {
    vi.useFakeTimers()
    seed()
    let finish!: (r: Response) => void
    fetchMock.mockImplementation(() => new Promise((r) => (finish = r)))
    const first = getBillLink(st())
    await vi.advanceTimersByTimeAsync(4000)
    expect((await first).link).toBeNull()
    finish(reply(201, { id: ID }))
    await vi.advanceTimersByTimeAsync(0)
    expect((await getBillLink(st())).link).toBe(LINK)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe("sharing with a link", () => {
  const shareGroup = () => fireEvent.click(screen.getByRole("button", { name: "Share with group" }))

  it("saves the bill only on tap, and ends the group message with the link", async () => {
    seed()
    const share = vi.fn().mockResolvedValue(undefined)
    setNav("share", share)
    render(<ShareStep />)
    expect(fetchMock).not.toHaveBeenCalled()
    shareGroup()
    await waitFor(() => expect(share).toHaveBeenCalled())
    expect(share.mock.calls[0]![0].text.endsWith(`\nSee what you had: ${LINK}`)).toBe(true)
  })

  it("copies a person's text with a link to their own bill", async () => {
    seed()
    const writeText = vi.fn().mockResolvedValue(undefined)
    setNav("clipboard", { writeText })
    render(<ShareStep />)
    fireEvent.click(screen.getByRole("button", { name: /^Rahul,/ }))
    fireEvent.click(screen.getByRole("button", { name: "Copy Rahul's summary as text" }))
    await waitFor(() => expect(writeText).toHaveBeenCalled())
    expect(writeText.mock.calls[0]![0].endsWith(`\nSee your bill: ${LINK}?p=2`)).toBe(true)
  })

  it("still shares, and says so, when the link can't be made", async () => {
    seed()
    fetchMock.mockRejectedValue(new TypeError("offline"))
    const share = vi.fn().mockResolvedValue(undefined)
    setNav("share", share)
    render(<><ShareStep /><Toaster /></>)
    shareGroup()
    await waitFor(() => expect(share).toHaveBeenCalled())
    expect(share.mock.calls[0]![0].text).not.toContain("/b/")
    expect(await screen.findByText(/Couldn’t create the bill link/)).toBeInTheDocument()
  })

  it("asks for another tap when the browser no longer counts the first", async () => {
    seed()
    const share = vi.fn().mockRejectedValueOnce(Object.assign(new Error("x"), { name: "NotAllowedError" })).mockResolvedValue(undefined)
    const writeText = vi.fn()
    setNav("share", share)
    setNav("clipboard", { writeText })
    render(<><ShareStep /><Toaster /></>)
    shareGroup()
    expect(await screen.findByText(/Tap again/)).toBeInTheDocument()
    expect(writeText).not.toHaveBeenCalled()
    shareGroup()
    await waitFor(() => expect(share).toHaveBeenCalledTimes(2))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe("copying after a wait", () => {
  it("asks for another tap when the clipboard refuses, then copies", async () => {
    seed()
    const writeText = vi.fn().mockRejectedValueOnce(new Error("no gesture")).mockResolvedValue(undefined)
    setNav("clipboard", { writeText })
    render(<><ShareStep /><Toaster /></>)
    fireEvent.click(screen.getByRole("button", { name: /^Rahul,/ }))
    const copy = screen.getByRole("button", { name: "Copy Rahul's summary as text" })
    fireEvent.click(copy)
    expect(await screen.findByText(/Tap again/)).toBeInTheDocument()
    await waitFor(() => expect(copy).toBeEnabled())
    fireEvent.click(copy)
    expect(await screen.findByText(/Copied Rahul's summary/)).toBeInTheDocument()
  })
})

describe("SharedBillPage", () => {
  const serve = () => {
    const wire = toSharedBill(st())
    fetchMock.mockImplementation(async () => reply(200, wire))
    st().clearAll()
    st().addPerson("Someone else")
  }

  it("shows the names, then your items, and remembers you", async () => {
    seed()
    const rahul = selectBreakdown(st())[1]!
    serve()
    const own = JSON.stringify(st().people)
    const first = render(<SharedBillPage id={ID} />)
    const amount = formatMoney(rahul.totalMinor, "INR")
    fireEvent.click(await screen.findByRole("button", { name: `Rahul, ${amount}` }))
    expect(screen.getByRole("heading", { name: "Rahul" })).toHaveFocus()
    expect(screen.getByText(amount)).toBeInTheDocument()
    expect(screen.getByText("2 of 3 shares · Beer")).toBeInTheDocument()
    first.unmount()

    render(<SharedBillPage id={ID} />)
    expect(await screen.findByRole("heading", { name: "Rahul" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "See everyone" }))
    expect(screen.getByRole("button", { name: /^Priya,/ })).toBeInTheDocument()
    // The viewer's own bill is left alone.
    expect(JSON.stringify(st().people)).toBe(own)
  })

  it("opens straight to the person in the link", async () => {
    seed()
    serve()
    window.history.replaceState(null, "", `/b/${ID}?p=3`)
    render(<SharedBillPage id={ID} />)
    expect(await screen.findByRole("heading", { name: "Dev" })).toBeInTheDocument()
  })

  it.each(["9", "0", "x"])("shows everyone when the link names nobody (?p=%s)", async (p) => {
    seed()
    serve()
    window.history.replaceState(null, "", `/b/${ID}?p=${p}`)
    render(<SharedBillPage id={ID} />)
    expect(await screen.findByRole("button", { name: /^Priya,/ })).toBeInTheDocument()
  })

  it("tells two people with the same name apart, and flags unassigned items", async () => {
    fetchMock.mockImplementation(async () =>
      reply(200, {
        v: 1, currency: "INR", people: ["Sam", "Sam"],
        items: [
          { name: "Soup", unitPriceMinor: 100, isShared: true, quantitiesMilli: [1000, 0] },
          { name: "Cake", unitPriceMinor: 200, isShared: true, quantitiesMilli: [0, 1000] },
          { name: "Lost", unitPriceMinor: 300, isShared: true, quantitiesMilli: [0, 0] },
        ],
      }),
    )
    render(<SharedBillPage id={ID} />)
    fireEvent.click((await screen.findAllByRole("button", { name: /^Sam,/ }))[1]!)
    expect(screen.getByText("Cake (shared)")).toBeInTheDocument()
    expect(screen.queryByText("Soup (shared)")).toBeNull()
    expect(screen.getByText(/1 item wasn’t assigned/)).toBeInTheDocument()
  })

  it("explains an expired link", async () => {
    fetchMock.mockImplementation(async () => reply(404, {}))
    render(<SharedBillPage id={ID} />)
    expect(await screen.findByText("This bill isn’t here")).toBeInTheDocument()
  })

  it("offers another try when loading fails", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("offline"))
    render(<SharedBillPage id={ID} />)
    const retry = await screen.findByRole("button", { name: "Try again" })
    seed()
    serve()
    fireEvent.click(retry)
    expect(await screen.findByRole("button", { name: /^Priya,/ })).toBeInTheDocument()
  })
})
