import * as React from "react"
import { ChevronDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import { StepShell } from "@/components/flow/StepShell"
import { ItemPanel } from "@/components/flow/ItemPanel"
import { AddItemRow } from "@/components/flow/AddItemRow"
import { CurrencyChip } from "@/components/flow/CurrencyChip"
import { UnassignedNotice } from "@/components/flow/UnassignedNotice"
import { useBillStore } from "@/store/useBillStore"
import { selectTotals } from "@/store/selectors"
import type { Item, Person } from "@/types"
import { formatMoney } from "@/lib/money"
import { cn } from "@/lib/cn"

function whoHasIt(item: Item, people: Person[]): string {
  const k = people.filter((p) => (item.quantitiesMilli[p.id] ?? 0) > 0).length
  if (k === 0) return "Unassigned"
  if (k === people.length) return "Everyone"
  return `${k} ${k === 1 ? "person" : "people"}`
}

/** Step 3: every item, split by everyone unless someone is taken off. */
export function ItemsStep() {
  const people = useBillStore((s) => s.people)
  const items = useBillStore((s) => s.items)
  const currency = useBillStore((s) => s.currency)
  const setStep = useBillStore((s) => s.setStep)
  const totals = useBillStore(selectTotals)
  const [openId, setOpenId] = React.useState<string | null>(null)

  return (
    <StepShell
      title="Did anyone skip something?"
      description={`Everything is split between all ${people.length}. Tap an item to take people off.`}
      footer={
        <Button type="button" className="h-12 text-base" onClick={() => setStep(4)}>
          Done · see the split
        </Button>
      }
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-muted-foreground">
          {items.length} item{items.length === 1 ? "" : "s"}
        </span>
        <CurrencyChip />
      </div>

      <ul className="flex flex-col gap-2">
        {items.map((it) => {
          const alloc = totals.perItem.find((a) => a.itemId === it.id)
          const who = whoHasIt(it, people)
          const open = openId === it.id
          // A shared item's price is its line; legacy quantity items show what they add up to.
          const price = formatMoney(
            it.isShared ? it.unitPriceMinor : (alloc?.lineTotalMinor ?? it.unitPriceMinor),
            currency,
          )
          return (
            <li key={it.id} className={cn("rounded-xl border bg-card", open && "border-primary")}>
              <button
                type="button"
                aria-expanded={open}
                aria-label={`${it.name}, ${who}, ${price}`}
                onClick={() => setOpenId(open ? null : it.id)}
                className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left"
              >
                <span className="min-w-0 flex-1 truncate">{it.name}</span>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium",
                    who === "Everyone" && "bg-primary/10 text-primary",
                    who === "Unassigned" && "bg-amber-500/15 text-amber-700 dark:text-amber-400",
                    who !== "Everyone" && who !== "Unassigned" && "bg-orange-500/10 text-orange-800 dark:text-orange-300",
                  )}
                >
                  {who}
                </span>
                <span
                  className={cn(
                    "w-20 shrink-0 text-right font-mono text-sm tabular-nums",
                    it.unitPriceMinor < 0 && "text-destructive",
                  )}
                >
                  {price}
                </span>
                <ChevronDown
                  className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")}
                  aria-hidden="true"
                />
              </button>
              {open ? <ItemPanel key={it.id} item={it} alloc={alloc} /> : null}
            </li>
          )
        })}
      </ul>

      <AddItemRow />

      {/* Below the list, so it can't shift the names while someone is tapping them. */}
      <UnassignedNotice />
    </StepShell>
  )
}
