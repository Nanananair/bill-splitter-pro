import * as React from "react"
import { Minus, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { DiscountToggle } from "@/components/flow/DiscountToggle"
import { useBillStore } from "@/store/useBillStore"
import type { ItemAllocation } from "@/store/selectors"
import type { Item } from "@/types"
import { formatMoney, fromMinor, toMinor } from "@/lib/money"
import { MILLI, QTY_STEP_MILLI, formatQty } from "@/lib/quantity"
import { cn } from "@/lib/cn"

interface ItemPanelProps {
  item: Item
  alloc: ItemAllocation | undefined
}

/** The opened item: who had it, uneven amounts, and editing the line itself. */
export function ItemPanel({ item, alloc }: ItemPanelProps) {
  const people = useBillStore((s) => s.people)
  const toggleShared = useBillStore((s) => s.toggleShared)
  const setAllQuantitiesMilli = useBillStore((s) => s.setAllQuantitiesMilli)
  const resetWeights = useBillStore((s) => s.resetWeights)
  const removeItem = useBillStore((s) => s.removeItem)

  const onItem = people.map((p) => item.quantitiesMilli[p.id] ?? 0).filter((v) => v > 0)
  const unequal = onItem.some((v) => v !== onItem[0])
  const [showAmounts, setShowAmounts] = React.useState(unequal)
  const amountsView = !item.isShared || showAmounts

  return (
    <div className="flex flex-col gap-4 border-t px-3 pb-4 pt-3">
      <LineEditor item={item} />

      {item.isShared && !amountsView ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <p className="text-xs text-muted-foreground">Tap who had this</p>
            <div className="flex">
              <Button
                type="button"
                variant="ghost"
                className="h-11 px-2 text-primary hover:text-primary"
                disabled={onItem.length === people.length}
                onClick={() => setAllQuantitiesMilli(item.id, MILLI)}
              >
                Select all
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="h-11 px-2"
                disabled={onItem.length === 0}
                onClick={() => setAllQuantitiesMilli(item.id, 0)}
              >
                Clear all
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2">
            {people.map((p) => {
              const on = (item.quantitiesMilli[p.id] ?? 0) > 0
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={on}
                  aria-label={`${p.name} had ${item.name}`}
                  onClick={() => toggleShared(item.id, p.id, !on)}
                  className={cn(
                    "h-11 truncate rounded-full border px-3 text-sm transition-colors",
                    on
                      ? "border-primary bg-primary/10 font-medium"
                      : "text-muted-foreground line-through",
                  )}
                >
                  {p.name}
                </button>
              )
            })}
          </div>
        </div>
      ) : null}

      {amountsView ? (
        <AmountsEditor item={item} alloc={alloc} />
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {item.isShared && !showAmounts ? (
          <Button type="button" variant="outline" className="h-11" onClick={() => setShowAmounts(true)}>
            Not equal amounts?
          </Button>
        ) : null}
        {item.isShared && showAmounts ? (
          <Button
            type="button"
            variant="outline"
            className="h-11"
            onClick={() => {
              resetWeights(item.id)
              setShowAmounts(false)
            }}
          >
            Split equally again
          </Button>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          className="ml-auto h-11 text-destructive hover:text-destructive"
          onClick={() => removeItem(item.id)}
        >
          <Trash2 />
          Remove item
        </Button>
      </div>
    </div>
  )
}

function LineEditor({ item }: { item: Item }) {
  const currency = useBillStore((s) => s.currency)
  const updateItem = useBillStore((s) => s.updateItem)
  const discount = item.unitPriceMinor < 0
  // The field shows the amount; the toggle carries the sign.
  const savedPrice = String(fromMinor(Math.abs(item.unitPriceMinor), currency))
  const [name, setName] = React.useState(item.name)
  const [price, setPrice] = React.useState(savedPrice)

  React.useEffect(() => setName(item.name), [item.name])
  React.useEffect(() => setPrice(savedPrice), [savedPrice])

  const commit = (patch: { name?: string; unitPriceMinor?: number }) => {
    const result = updateItem(item.id, patch)
    if (!result.ok) {
      toast.error(result.error ?? "Could not update item")
      setName(item.name)
      setPrice(savedPrice)
    }
  }

  const commitPrice = (amount: number) => {
    const minor = toMinor(amount, currency)
    setPrice(String(fromMinor(Math.abs(minor), currency)))
    if (minor !== item.unitPriceMinor) commit({ unitPriceMinor: minor })
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <label className="flex flex-1 flex-col gap-1 text-xs text-muted-foreground">
          Item name
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name !== item.name && commit({ name })}
            maxLength={120}
            className="h-11 text-base text-foreground"
          />
        </label>
        <label className="flex w-28 flex-col gap-1 text-xs text-muted-foreground">
          {item.isShared ? "Price" : "Price each"}
          <Input
            type="number"
            inputMode="decimal"
            step="0.01"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            onBlur={() => commitPrice(discount ? -Math.abs(Number(price)) : Number(price))}
            className={cn("h-11 text-base", discount ? "text-destructive" : "text-foreground")}
          />
        </label>
      </div>
      <DiscountToggle
        pressed={discount}
        aria-label={`Discount: ${item.name}`}
        onToggle={() => {
          const amount = Math.abs(Number(price))
          commitPrice(discount ? amount : -amount)
        }}
      />
    </div>
  )
}

/** −/+ per person: shares of the line (shared) or units at the unit price (legacy). */
function AmountsEditor({ item, alloc }: ItemPanelProps) {
  const people = useBillStore((s) => s.people)
  const currency = useBillStore((s) => s.currency)
  const setQuantityMilli = useBillStore((s) => s.setQuantityMilli)
  const unit = item.isShared ? "shares" : "quantity"

  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs text-muted-foreground">
        {item.isShared
          ? "Shares of the price — e.g. 2 for someone who had twice as much"
          : `${formatMoney(item.unitPriceMinor, currency)} each`}
      </p>
      <ul className="flex flex-col divide-y">
        {people.map((p) => {
          const milli = item.quantitiesMilli[p.id] ?? 0
          const share = alloc?.perPersonMinor[p.id] ?? 0
          return (
            <li key={p.id} className="flex items-center gap-2 py-1.5">
              <span className={cn("min-w-0 flex-1 truncate text-sm", milli === 0 && "text-muted-foreground")}>
                {p.name}
              </span>
              <Button
                type="button"
                variant="outline"
                className="h-11 w-11 p-0"
                aria-label={`Less for ${p.name}`}
                disabled={milli === 0}
                onClick={() => setQuantityMilli(item.id, p.id, Math.max(0, milli - QTY_STEP_MILLI))}
              >
                <Minus />
              </Button>
              <Input
                type="number"
                inputMode="decimal"
                min="0"
                step="1"
                aria-label={`${p.name}'s ${unit}`}
                value={formatQty(milli)}
                onChange={(e) =>
                  setQuantityMilli(item.id, p.id, Math.max(0, Number(e.target.value) * MILLI))
                }
                className="h-11 w-16 text-center"
              />
              <Button
                type="button"
                variant="outline"
                className="h-11 w-11 p-0"
                aria-label={`More for ${p.name}`}
                onClick={() => setQuantityMilli(item.id, p.id, milli + QTY_STEP_MILLI)}
              >
                <Plus />
              </Button>
              <span
                className={cn(
                  "w-20 shrink-0 text-right font-mono text-xs tabular-nums",
                  share < 0 ? "text-destructive" : "text-muted-foreground",
                )}
              >
                {formatMoney(share, currency)}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
