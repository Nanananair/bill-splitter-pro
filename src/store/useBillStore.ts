import { create } from "zustand"
import { persist, createJSONStorage } from "zustand/middleware"
import type {
  CurrencyCode,
  Item,
  ItemId,
  Person,
  PersonId,
  Step,
} from "@/types"
import { toMinor } from "@/lib/money"
import { MILLI } from "@/lib/quantity"

const DEFAULT_CURRENCY: CurrencyCode = "INR"

function validateItem(name: string, unitPriceMinor: number): string | null {
  if (!name) return "Item name cannot be empty."
  if (!Number.isFinite(unitPriceMinor) || unitPriceMinor === 0) {
    return "Price cannot be zero."
  }
  return null
}

function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID()
  }
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}

export interface BillState {
  people: Person[]
  items: Item[]
  currency: CurrencyCode
  step: Step

  // Actions
  addPerson: (name: string) => { ok: boolean; error?: string }
  removePerson: (id: PersonId) => void
  /** A blank name keeps the old one; a name already on the bill is refused. */
  renamePerson: (id: PersonId, name: string) => { ok: boolean; error?: string }

  addPeopleFromText: (text: string) => { added: number; errors: string[] }

  /** New items are shared by everyone unless `isShared` is false (legacy). */
  addItem: (input: { name: string; unitPriceMinor: number; isShared?: boolean }) =>
    { ok: boolean; error?: string }
  addScannedItems: (items: { name: string; priceMinor: number }[]) => { added: number }
  updateItem: (
    itemId: ItemId,
    patch: { name?: string; unitPriceMinor?: number },
  ) => { ok: boolean; error?: string }
  /** "Split equally again": everyone on the item back to one share. */
  resetWeights: (itemId: ItemId) => void
  removeItem: (id: ItemId) => void
  setQuantityMilli: (itemId: ItemId, personId: PersonId, milli: number) => void
  setAllQuantitiesMilli: (itemId: ItemId, milli: number) => void
  toggleShared: (itemId: ItemId, personId: PersonId, included: boolean) => void

  setCurrency: (code: CurrencyCode) => void

  setStep: (step: Step) => void

  clearAll: () => void
}

// Shared items default to "everyone is in"; non-shared items default to
// unassigned (0) so adding an item costs one tap per person who actually had
// it, instead of N taps to remove everyone who didn't.
const initialQuantitiesFor = (people: Person[], isShared: boolean) =>
  Object.fromEntries(
    people.map((p) => [p.id, isShared ? MILLI : 0]),
  ) as Record<PersonId, number>

export const useBillStore = create<BillState>()(
  persist(
    (set, get) => ({
      people: [],
      items: [],
      currency: DEFAULT_CURRENCY,
      step: 1,

      addPerson: (rawName) => {
        const name = rawName.trim()
        if (!name) return { ok: false, error: "Name cannot be empty." }
        const exists = get().people.some(
          (p) => p.name.toLowerCase() === name.toLowerCase(),
        )
        if (exists) return { ok: false, error: `${name} is already on the bill.` }
        const newPerson: Person = { id: uid(), name }
        set((s) => ({
          people: [...s.people, newPerson],
          // A newcomer joins only items that still include everyone: once
          // someone has been taken off an item, who had it has been decided.
          items: s.items.map((it) => ({
            ...it,
            quantitiesMilli: {
              ...it.quantitiesMilli,
              [newPerson.id]:
                it.isShared && s.people.every((p) => (it.quantitiesMilli[p.id] ?? 0) > 0)
                  ? MILLI
                  : 0,
            },
          })),
        }))
        return { ok: true }
      },

      removePerson: (id) =>
        set((s) => ({
          people: s.people.filter((p) => p.id !== id),
          items: s.items.map((it) => {
            const next = { ...it.quantitiesMilli }
            delete next[id]
            return { ...it, quantitiesMilli: next }
          }),
        })),

      renamePerson: (id, rawName) => {
        const name = rawName.trim()
        if (!name) return { ok: true }
        const clash = get().people.some(
          (p) => p.id !== id && p.name.toLowerCase() === name.toLowerCase(),
        )
        if (clash) return { ok: false, error: `${name} is already on the bill.` }
        set((s) => ({
          people: s.people.map((p) => (p.id === id ? { ...p, name } : p)),
        }))
        return { ok: true }
      },

      addPeopleFromText: (text) => {
        const trimmed = text.trim()
        const errors: string[] = []
        let added = 0
        if (/^\d+$/.test(trimmed) && Number(trimmed) >= 1 && Number(trimmed) <= 50) {
          // "10" means Person 1…Person 10, renamed later; ones already on the bill are kept.
          for (let n = 1; n <= Number(trimmed); n++) {
            if (get().addPerson(`Person ${n}`).ok) added++
          }
          return { added, errors }
        }
        for (const name of trimmed.split(/[,\n]/)) {
          if (!name.trim()) continue
          const result = get().addPerson(name)
          if (result.ok) added++
          else errors.push(result.error ?? `Could not add ${name.trim()}.`)
        }
        return { added, errors }
      },

      addItem: ({ name, unitPriceMinor, isShared = true }) => {
        const trimmed = name.trim()
        const invalid = validateItem(trimmed, unitPriceMinor)
        if (invalid) return { ok: false, error: invalid }
        const item: Item = {
          id: uid(),
          name: trimmed,
          unitPriceMinor,
          isShared,
          quantitiesMilli: initialQuantitiesFor(get().people, isShared),
        }
        set((s) => ({ items: [...s.items, item] }))
        return { ok: true }
      },

      addScannedItems: (scanned) => {
        let added = 0
        for (const it of scanned) {
          if (get().addItem({ name: it.name, unitPriceMinor: it.priceMinor }).ok) added++
        }
        return { added }
      },

      updateItem: (itemId, patch) => {
        const current = get().items.find((it) => it.id === itemId)
        if (!current) return { ok: false, error: "Item not found." }
        const name = (patch.name ?? current.name).trim()
        const unitPriceMinor = patch.unitPriceMinor ?? current.unitPriceMinor
        const invalid = validateItem(name, unitPriceMinor)
        if (invalid) return { ok: false, error: invalid }
        set((s) => ({
          items: s.items.map((it) =>
            it.id === itemId ? { ...it, name, unitPriceMinor } : it,
          ),
        }))
        return { ok: true }
      },

      resetWeights: (itemId) =>
        set((s) => ({
          items: s.items.map((it) =>
            it.id === itemId
              ? {
                  ...it,
                  quantitiesMilli: Object.fromEntries(
                    Object.entries(it.quantitiesMilli).map(([id, v]) => [id, v > 0 ? MILLI : 0]),
                  ),
                }
              : it,
          ),
        })),

      removeItem: (id) =>
        set((s) => ({ items: s.items.filter((it) => it.id !== id) })),

      setQuantityMilli: (itemId, personId, milli) =>
        set((s) => ({
          items: s.items.map((it) =>
            it.id === itemId
              ? {
                  ...it,
                  quantitiesMilli: {
                    ...it.quantitiesMilli,
                    [personId]: Math.max(0, Math.round(milli)),
                  },
                }
              : it,
          ),
        })),

      // Bulk "Everyone" / "Clear" — one store write instead of one per person.
      setAllQuantitiesMilli: (itemId, milli) =>
        set((s) => ({
          items: s.items.map((it) =>
            it.id === itemId
              ? {
                  ...it,
                  quantitiesMilli: Object.fromEntries(
                    s.people.map((p) => [p.id, Math.max(0, Math.round(milli))]),
                  ),
                }
              : it,
          ),
        })),

      toggleShared: (itemId, personId, included) =>
        set((s) => ({
          items: s.items.map((it) =>
            it.id === itemId
              ? {
                  ...it,
                  quantitiesMilli: {
                    ...it.quantitiesMilli,
                    [personId]: included ? MILLI : 0,
                  },
                }
              : it,
          ),
        })),

      setCurrency: (code) =>
        set(() => ({ currency: code.toUpperCase() })),

      setStep: (step) => set(() => ({ step })),

      clearAll: () =>
        set(() => ({
          people: [],
          items: [],
          step: 1,
        })),
    }),
    {
      name: "bill-splitter-pro",
      version: 3,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        people: s.people,
        items: s.items,
        currency: s.currency,
        step: s.step,
      }),
      migrate: (persisted: unknown, fromVersion: number) => {
        if (!persisted || typeof persisted !== "object") {
          return persisted as Partial<BillState>
        }
        const v2 = fromVersion >= 2 ? (persisted as Partial<BillState>) : migrateToV2(persisted)
        return fromVersion >= 3 ? v2 : sharedWeightsToMilli(v2)
      },
    },
  ),
)

// v2 stored shared items as 0/1 flags; v3 stores weights in milli (1 share =
// MILLI), so uneven splits can live on the same item.
function sharedWeightsToMilli(state: Partial<BillState>): Partial<BillState> {
  return {
    ...state,
    items: (state.items ?? []).map((it) =>
      it.isShared
        ? {
            ...it,
            quantitiesMilli: Object.fromEntries(
              Object.entries(it.quantitiesMilli).map(([id, v]) => [id, v > 0 ? MILLI : 0]),
            ),
          }
        : it,
    ),
  }
}

// Old (v0/v1) persisted state used floating-point rupees and decimal qty.
// Bring it forward to integer minor units + milli-fixed-point quantities.
function migrateToV2(persisted: object): Partial<BillState> {
  const legacy = persisted as {
    people?: Array<{ id?: string; name?: string } | string>
    items?: Array<{
      id?: string
      name?: string
      unitPrice?: number
      isShared?: boolean
      quantities?: Record<string, number>
    }>
    currency?: string
  }
  const currency = (legacy.currency ?? DEFAULT_CURRENCY).toUpperCase()
  const peopleRaw = legacy.people ?? []
  // v0/v1 may have stored people as plain strings; rebuild them with ids.
  const people: Person[] = peopleRaw.map((p) =>
    typeof p === "string"
      ? { id: uid(), name: p }
      : { id: p.id ?? uid(), name: p.name ?? "" },
  )
  const nameToId = new Map(people.map((p) => [p.name, p.id]))
  const items: Item[] = (legacy.items ?? []).map((it) => {
    const isShared = !!it.isShared
    const quantitiesMilli: Record<PersonId, number> = {}
    for (const [key, qty] of Object.entries(it.quantities ?? {})) {
      // Legacy keys were the person's name; map to the new id when possible.
      const id = nameToId.get(key) ?? key
      quantitiesMilli[id] = isShared
        ? qty > 0 ? 1 : 0
        : Math.max(0, Math.round((qty ?? 0) * MILLI))
    }
    return {
      id: it.id ?? uid(),
      name: it.name ?? "",
      unitPriceMinor: toMinor(it.unitPrice ?? 0, currency),
      isShared,
      quantitiesMilli,
    }
  })
  return { people, items, currency }
}
