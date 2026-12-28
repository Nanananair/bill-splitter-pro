import * as React from "react"
import { ChevronDown, Copy, Share2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { StepShell } from "@/components/flow/StepShell"
import { BreakdownLines } from "@/components/flow/BreakdownLines"
import { UnassignedNotice } from "@/components/flow/UnassignedNotice"
import { useBillStore } from "@/store/useBillStore"
import { selectBreakdown, selectTotals, selectUnassignedItems } from "@/store/selectors"
import type { PersonBreakdown } from "@/store/selectors"
import { getBillLink, personLink } from "@/lib/billLink"
import { formatMoney } from "@/lib/money"
import {
  buildGroupText,
  copyPersonText,
  sharePersonCard,
  shareGroupText,
  type ShareOptions,
  type ShareOutcome,
} from "@/lib/share"
import { cn } from "@/lib/cn"

/** Saves the bill for its link, then shares. Without a link, shares anyway. */
async function run(
  fn: (link: string | null, options: ShareOptions) => Promise<ShareOutcome>,
  copiedMessage: string,
) {
  try {
    const { link, waited } = await getBillLink(useBillStore.getState())
    const outcome = await fn(link, { mayNeedAnotherTap: waited })
    if (outcome === "tap-again") {
      toast.info("Almost there. Tap again to send it.")
      return
    }
    if (outcome === "copied") toast.success(copiedMessage)
    if (!link && outcome !== "cancelled") {
      toast.warning("Couldn’t create the bill link, so it was left out.")
    }
  } catch (err) {
    toast.error(err instanceof Error ? err.message : "Could not share that.")
  }
}

/** Step 4: the split, and one button to send it to the group. */
export function ShareStep() {
  const currency = useBillStore((s) => s.currency)
  const totals = useBillStore(selectTotals)
  const breakdowns = useBillStore(selectBreakdown)
  const unassignedCount = useBillStore((s) => selectUnassignedItems(s).length)
  const [openId, setOpenId] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  const n = breakdowns.length

  const shareGroup = async () => {
    setBusy(true)
    await run(
      (link, options) =>
        shareGroupText(
          buildGroupText(breakdowns, totals.grandTotalMinor, currency, unassignedCount, link),
          "Bill total",
          options,
        ),
      "Copied the bill summary to the clipboard.",
    )
    setBusy(false)
  }

  return (
    <StepShell
      title={formatMoney(totals.grandTotalMinor, currency)}
      description={`${n} ${n === 1 ? "person" : "people"} · tap someone to see what they had`}
      footer={
        <Button
          type="button"
          className="h-12 text-base"
          disabled={busy || n === 0}
          onClick={shareGroup}
        >
          <Share2 />
          Share with group
        </Button>
      }
    >
      <UnassignedNotice />
      <ul className="flex flex-col divide-y rounded-xl border bg-card">
        {breakdowns.map((b, index) => {
          const open = openId === b.person.id
          const amount = formatMoney(b.totalMinor, currency)
          return (
            <li key={b.person.id}>
              <button
                type="button"
                aria-expanded={open}
                aria-label={`${b.person.name}, ${amount}`}
                onClick={() => setOpenId(open ? null : b.person.id)}
                className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left"
              >
                <span className="min-w-0 flex-1 truncate">{b.person.name}</span>
                <span
                  className={cn(
                    "font-mono font-semibold tabular-nums",
                    b.totalMinor < 0 && "text-destructive",
                  )}
                >
                  {amount}
                </span>
                <ChevronDown
                  className={cn("h-4 w-4 text-muted-foreground transition-transform", open && "rotate-180")}
                  aria-hidden="true"
                />
              </button>
              {open ? <PersonDetail breakdown={b} index={index} /> : null}
            </li>
          )
        })}
      </ul>
    </StepShell>
  )
}

function PersonDetail({ breakdown: b, index }: { breakdown: PersonBreakdown; index: number }) {
  const currency = useBillStore((s) => s.currency)
  const [busy, setBusy] = React.useState(false)
  const own = (link: string | null) => link && personLink(link, index)
  const send = async (fn: Parameters<typeof run>[0]) => {
    setBusy(true)
    await run(fn, copied)
    setBusy(false)
  }
  const copied = `Copied ${b.person.name}'s summary to the clipboard.`
  return (
    <div className="flex flex-col gap-3 px-4 pb-4">
      <BreakdownLines lines={b.lines} currency={currency} />
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-11 flex-1"
          aria-label={`Share ${b.person.name}'s summary`}
          disabled={busy}
          onClick={() => send((link, options) => sharePersonCard(b, currency, own(link), options))}
        >
          <Share2 />
          Share
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11 flex-1"
          aria-label={`Copy ${b.person.name}'s summary as text`}
          disabled={busy}
          onClick={() => send((link, options) => copyPersonText(b, currency, own(link), options))}
        >
          <Copy />
          Copy text
        </Button>
      </div>
    </div>
  )
}
