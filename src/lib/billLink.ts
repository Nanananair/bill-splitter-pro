import {
  MAX_NAME_CHARS,
  isBillId,
  parseSharedBill,
  type SharedBill,
} from "../../api/_lib/sharedBill"
import type { Item, Person } from "@/types"

export interface Bill {
  people: Person[]
  items: Item[]
  currency: string
}

const LAST_LINK_KEY = "bsp.lastLink"
/** Links live 90 days; make a new one well before an old one runs out. */
const REUSE_MS = 7 * 24 * 60 * 60 * 1000
/** Browsers only open the share sheet shortly after a tap. */
const WAIT_MS = 4000

export function toSharedBill({ people, items, currency }: Bill): SharedBill {
  return {
    v: 1,
    currency: currency.toUpperCase(),
    people: people.map((p) => p.name.slice(0, MAX_NAME_CHARS)),
    items: items.map((it) => ({
      name: it.name.slice(0, MAX_NAME_CHARS),
      unitPriceMinor: it.unitPriceMinor,
      isShared: it.isShared,
      quantitiesMilli: people.map((p) => it.quantitiesMilli[p.id] ?? 0),
    })),
  }
}

/** Ids are positions, so the selectors that total the live bill work on it as is. */
export function fromSharedBill(shared: SharedBill): Bill {
  return {
    currency: shared.currency,
    people: shared.people.map((name, i) => ({ id: String(i), name })),
    items: shared.items.map((it, i) => ({
      id: String(i),
      name: it.name,
      unitPriceMinor: it.unitPriceMinor,
      isShared: it.isShared,
      quantitiesMilli: Object.fromEntries(it.quantitiesMilli.map((q, p) => [String(p), q])),
    })),
  }
}

function savedLink(body: string): string | null {
  try {
    const last = JSON.parse(localStorage.getItem(LAST_LINK_KEY) ?? "null") as
      | { body?: unknown; id?: unknown; at?: unknown }
      | null
    if (!last || last.body !== body || !isBillId(last.id)) return null
    const age = Date.now() - Number(last.at)
    return age >= 0 && age < REUSE_MS ? urlFor(last.id) : null
  } catch {
    return null
  }
}

const urlFor = (id: string) => `${window.location.origin}/b/${id}`

let pending: { body: string; link: Promise<string | null> } | null = null

async function create(body: string): Promise<string | null> {
  try {
    const res = await fetch("/api/bills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    })
    const { id } = (await res.json()) as { id?: unknown }
    if (!res.ok || !isBillId(id)) return null
    try {
      localStorage.setItem(LAST_LINK_KEY, JSON.stringify({ body, id, at: Date.now() }))
    } catch {
      // Storage is full or blocked; the link still works.
    }
    return urlFor(id)
  } catch {
    return null
  } finally {
    pending = null
  }
}

export interface BillLinkResult {
  link: string | null
  /** The network was involved, so the browser may no longer count the tap. */
  waited: boolean
}

/**
 * The link to a view-only copy of this bill, saving it online if this exact
 * bill hasn't been shared lately. Null when that fails or takes too long, so
 * sharing never depends on it; a slow save still finishes for the next try.
 */
export async function getBillLink(bill: Bill): Promise<BillLinkResult> {
  const body = JSON.stringify(toSharedBill(bill))
  const saved = savedLink(body)
  if (saved) return { link: saved, waited: false }
  if (pending?.body !== body) pending = { body, link: create(body) }
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), WAIT_MS)
  })
  try {
    return { link: await Promise.race([pending.link, timeout]), waited: true }
  } finally {
    clearTimeout(timer)
  }
}

/** Opens straight to one person, by their position on the bill (from 0). */
export function personLink(billLink: string, index: number): string {
  return `${billLink}?p=${index + 1}`
}

/** Null when the bill has expired or never existed; throws when it can't be loaded. */
export async function fetchSharedBill(id: string): Promise<Bill | null> {
  if (!isBillId(id)) return null
  const res = await fetch(`/api/bills?id=${id}`)
  if (res.status === 404) return null
  const shared = res.ok ? parseSharedBill(await res.json()) : null
  if (!shared) throw new Error("Could not load this bill.")
  return fromSharedBill(shared)
}
