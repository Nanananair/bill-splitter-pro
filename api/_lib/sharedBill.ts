/**
 * The stored form of a shared bill. No imports, because both the API and the
 * client use it. People are identified by position, so names may repeat.
 */
export interface SharedBill {
  v: 1
  currency: string
  people: string[]
  items: SharedBillItem[]
}

export interface SharedBillItem {
  name: string
  unitPriceMinor: number
  isShared: boolean
  /** Same order as `people`; see `Item.quantitiesMilli`. */
  quantitiesMilli: number[]
}

export const MAX_PEOPLE = 200
export const MAX_ITEMS = 500
export const MAX_NAME_CHARS = 120
const MAX_PRICE_MINOR = 1e12
const MAX_QUANTITY_MILLI = 1e9

/** 128 random bits, base64url. */
export function isBillId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{22}$/.test(value)
}

const isName = (v: unknown): v is string =>
  typeof v === "string" && v.trim().length > 0 && v.length <= MAX_NAME_CHARS

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v)

/** Returns a clean copy holding only known fields, or null if anything is off. */
export function parseSharedBill(input: unknown): SharedBill | null {
  if (!isObject(input) || input.v !== 1) return null
  const { currency, people, items } = input
  if (typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) return null
  if (!Array.isArray(people) || people.length === 0 || people.length > MAX_PEOPLE) return null
  if (!people.every(isName)) return null
  if (!Array.isArray(items) || items.length > MAX_ITEMS) return null

  const cleanItems: SharedBillItem[] = []
  for (const it of items as unknown[]) {
    if (!isObject(it)) return null
    const { name, unitPriceMinor, isShared, quantitiesMilli } = it
    if (!isName(name) || typeof isShared !== "boolean") return null
    if (!Number.isInteger(unitPriceMinor) || Math.abs(unitPriceMinor as number) > MAX_PRICE_MINOR) return null
    if (!Array.isArray(quantitiesMilli) || quantitiesMilli.length !== people.length) return null
    if (!quantitiesMilli.every((q) => Number.isInteger(q) && q >= 0 && q <= MAX_QUANTITY_MILLI)) return null
    cleanItems.push({
      name,
      unitPriceMinor: unitPriceMinor as number,
      isShared,
      quantitiesMilli: [...(quantitiesMilli as number[])],
    })
  }
  return { v: 1, currency, people: [...(people as string[])], items: cleanItems }
}
