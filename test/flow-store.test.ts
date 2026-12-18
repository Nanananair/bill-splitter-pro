import { beforeEach, describe, expect, it } from "vitest"
import { useBillStore } from "@/store/useBillStore"
import { MILLI } from "@/lib/quantity"

const reset = () =>
  useBillStore.setState({ people: [], items: [], currency: "INR", step: 1 })

const st = () => useBillStore.getState()
const ids = () => st().people.map((p) => p.id)

describe("flow store actions", () => {
  beforeEach(reset)

  it("scan first then people joins everyone", () => {
    expect(st().addScannedItems([{ name: "Naan", priceMinor: 30000 }])).toEqual({ added: 1 })
    st().addPerson("A")
    st().addPerson("B")
    const [a, b] = ids()
    const naan = st().items[0]!
    expect(naan.isShared).toBe(true)
    expect(naan.quantitiesMilli).toEqual({ [a!]: MILLI, [b!]: MILLI })
  })

  it("addScannedItems skips blank names and zero prices", () => {
    expect(
      st().addScannedItems([
        { name: "  ", priceMinor: 100 },
        { name: "Free", priceMinor: 0 },
        { name: "Dal", priceMinor: 4500 },
      ]),
    ).toEqual({ added: 1 })
  })

  it("new person skips items with exceptions", () => {
    st().addPerson("A")
    st().addPerson("B")
    st().addItem({ name: "Beer", unitPriceMinor: 1000 })
    st().addItem({ name: "Rice", unitPriceMinor: 500 })
    const [, b] = ids()
    const [beer, rice] = st().items
    st().toggleShared(beer!.id, b!, false)
    st().addPerson("C")
    const c = ids()[2]!
    expect(st().items[0]!.quantitiesMilli[c]).toBe(0)
    expect(st().items[1]!.quantitiesMilli[c]).toBe(MILLI)
    expect(rice!.isShared).toBe(true)
  })

  it("new person joins an all-in item with unequal weights at MILLI", () => {
    st().addPerson("A")
    st().addPerson("B")
    st().addItem({ name: "Beer", unitPriceMinor: 1000 })
    const itemId = st().items[0]!.id
    st().setQuantityMilli(itemId, ids()[0]!, 2 * MILLI)
    st().addPerson("C")
    expect(st().items[0]!.quantitiesMilli[ids()[2]!]).toBe(MILLI)
  })

  it("addPeopleFromText parses lists", () => {
    expect(st().addPeopleFromText("Priya, , priya,Rahul\nAmit")).toEqual({
      added: 3,
      errors: ["priya is already on the bill."],
    })
    expect(st().people.map((p) => p.name)).toEqual(["Priya", "Rahul", "Amit"])
  })

  it("addPeopleFromText adds numbered people", () => {
    st().addPerson("Person 1")
    expect(st().addPeopleFromText(" 3 ")).toEqual({ added: 2, errors: [] })
    expect(st().people.map((p) => p.name)).toEqual(["Person 1", "Person 2", "Person 3"])
  })

  it("addItem defaults to a shared item for everyone", () => {
    st().addPerson("A")
    st().addItem({ name: "Paneer", unitPriceMinor: 5200 })
    expect(st().items[0]!.isShared).toBe(true)
    expect(st().items[0]!.quantitiesMilli[ids()[0]!]).toBe(MILLI)
  })

  it("updateItem validates and edits", () => {
    st().addItem({ name: "Naan", unitPriceMinor: 300 })
    const id = st().items[0]!.id
    expect(st().updateItem(id, { unitPriceMinor: 0 }).ok).toBe(false)
    expect(st().updateItem(id, { name: "  " }).ok).toBe(false)
    expect(st().updateItem(id, { name: " Garlic naan ", unitPriceMinor: 480 })).toEqual({ ok: true })
    expect(st().items[0]).toMatchObject({ name: "Garlic naan", unitPriceMinor: 480 })
  })

  it("resetWeights sets included people back to one share", () => {
    st().addPerson("A")
    st().addPerson("B")
    st().addPerson("C")
    st().addItem({ name: "Beer", unitPriceMinor: 1000 })
    const itemId = st().items[0]!.id
    const [a, b, c] = ids()
    st().setQuantityMilli(itemId, a!, 2 * MILLI)
    st().toggleShared(itemId, b!, false)
    st().setQuantityMilli(itemId, c!, MILLI / 2)
    st().resetWeights(itemId)
    expect(st().items[0]!.quantitiesMilli).toEqual({ [a!]: MILLI, [b!]: 0, [c!]: MILLI })
  })

  it("setStep moves between steps", () => {
    st().setStep(3)
    expect(st().step).toBe(3)
  })

  it("clearAll returns to step 1", () => {
    st().addPerson("A")
    st().setStep(4)
    st().clearAll()
    expect(st().step).toBe(1)
    expect(st().people).toEqual([])
  })
})
