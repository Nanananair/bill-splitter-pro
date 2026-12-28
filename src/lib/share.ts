import type { PersonBreakdown } from "@/store/selectors"
import { formatMoney } from "@/lib/money"
import { lineLabel, renderPersonCard } from "@/lib/shareCard"

export type ShareOutcome = "shared-image" | "shared-text" | "copied" | "cancelled" | "tap-again"

export interface ShareOptions {
  /**
   * Report a refusal that a fresh tap may cure as "tap-again". Set it when
   * something slow ran since the tap.
   */
  mayNeedAnotherTap?: boolean
}

/** Plain-text version — the fallback, and the "Copy text" action. */
export function buildPersonText(b: PersonBreakdown, currency: string, link?: string | null): string {
  const head = `${b.person.name} — ${formatMoney(b.totalMinor, currency)}`
  const body = b.lines.map(
    (l) => `${lineLabel(l)}: ${formatMoney(l.shareMinor, currency)}`,
  )
  const foot = `Total: ${formatMoney(b.totalMinor, currency)}`
  return [head, "", ...body, "", foot, ...(link ? [`See your bill: ${link}`] : [])].join("\n")
}

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "share"
}

function isAbort(err: unknown): boolean {
  return err instanceof Error && err.name === "AbortError"
}

function needsAnotherTap(err: unknown, options?: ShareOptions): boolean {
  return Boolean(options?.mayNeedAnotherTap) && err instanceof Error && err.name === "NotAllowedError"
}

async function copyText(text: string): Promise<void> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return
    }
  } catch {
    // Fall through to the legacy path below.
  }
  // Non-secure contexts and older browsers have no async clipboard.
  const ta = document.createElement("textarea")
  ta.value = text
  ta.setAttribute("readonly", "")
  ta.style.position = "fixed"
  ta.style.opacity = "0"
  document.body.appendChild(ta)
  ta.select()
  try {
    if (!document.execCommand("copy")) throw new Error("Copy was blocked.")
  } finally {
    document.body.removeChild(ta)
  }
}

async function copyOrAskAgain(text: string, options?: ShareOptions): Promise<ShareOutcome> {
  try {
    await copyText(text)
    return "copied"
  } catch (err) {
    if (options?.mayNeedAnotherTap) return "tap-again"
    throw err
  }
}

export async function copyPersonText(
  b: PersonBreakdown,
  currency: string,
  link?: string | null,
  options?: ShareOptions,
): Promise<ShareOutcome> {
  return copyOrAskAgain(buildPersonText(b, currency, link), options)
}

/**
 * Open the OS share sheet with the person's summary as an image, so it can be
 * sent to WhatsApp in one step. Degrades: image -> text share -> clipboard,
 * so no browser is left without a way to hand someone their share.
 */
export async function sharePersonCard(
  b: PersonBreakdown,
  currency: string,
  link?: string | null,
  options?: ShareOptions,
): Promise<ShareOutcome> {
  const text = buildPersonText(b, currency, link)
  const title = `${b.person.name} — ${formatMoney(b.totalMinor, currency)}`

  let file: File | undefined
  try {
    const blob = await renderPersonCard(b, currency)
    file = new File([blob], `${slugify(b.person.name)}-share.png`, {
      type: "image/png",
    })
  } catch {
    // Rendering failed — still worth sharing the text below.
  }

  // Sharing files needs a secure context, a user gesture, and platform support.
  if (file && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title, text })
      return "shared-image"
    } catch (err) {
      if (isAbort(err)) return "cancelled"
      if (needsAnotherTap(err, options)) return "tap-again"
      // Some platforms advertise file sharing then refuse it; keep degrading.
    }
  }

  if (navigator.share) {
    try {
      await navigator.share({ title, text })
      return "shared-text"
    } catch (err) {
      if (isAbort(err)) return "cancelled"
      if (needsAnotherTap(err, options)) return "tap-again"
    }
  }

  return copyOrAskAgain(text, options)
}

/** One message for the group chat: the bill total and everyone's amount. */
export function buildGroupText(
  breakdowns: PersonBreakdown[],
  grandTotalMinor: number,
  currency: string,
  unassignedCount: number,
  link?: string | null,
): string {
  const n = breakdowns.length
  const lines = [
    `Bill total: ${formatMoney(grandTotalMinor, currency)} · ${n} ${n === 1 ? "person" : "people"}`,
    ...breakdowns.map((b) => `${b.person.name} ${formatMoney(b.totalMinor, currency)}`),
  ]
  if (unassignedCount > 0) {
    lines.push(
      unassignedCount === 1
        ? "1 item isn't assigned to anyone yet."
        : `${unassignedCount} items aren't assigned to anyone yet.`,
    )
  }
  if (link) lines.push(`See what you had: ${link}`)
  return lines.join("\n")
}

/** Share the group message via the OS share sheet, or copy it. */
export async function shareGroupText(
  text: string,
  title: string,
  options?: ShareOptions,
): Promise<ShareOutcome> {
  if (navigator.share) {
    try {
      await navigator.share({ title, text })
      return "shared-text"
    } catch (err) {
      if (isAbort(err)) return "cancelled"
      if (needsAnotherTap(err, options)) return "tap-again"
    }
  }
  return copyOrAskAgain(text, options)
}
