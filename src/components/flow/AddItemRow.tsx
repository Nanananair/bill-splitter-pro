import * as React from "react"
import { Minus, Plus } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useBillStore } from "@/store/useBillStore"
import { toMinor } from "@/lib/money"
import { cn } from "@/lib/cn"

/**
 * Add an item by hand. A negative price is a discount; the toggle is there
 * because phone number pads often have no minus key.
 */
export function AddItemRow() {
  const currency = useBillStore((s) => s.currency)
  const addItem = useBillStore((s) => s.addItem)
  const [name, setName] = React.useState("")
  const [price, setPrice] = React.useState("")
  const [discount, setDiscount] = React.useState(false)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const amount = discount ? -Math.abs(Number(price)) : Number(price)
    const result = addItem({ name, unitPriceMinor: toMinor(amount, currency) })
    if (!result.ok) {
      toast.error(result.error ?? "Could not add item")
      return
    }
    setName("")
    setPrice("")
    setDiscount(false)
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 rounded-xl border border-dashed p-2">
      <div className="flex items-center gap-2">
        <Input
          aria-label="New item name"
          placeholder="Add an item"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={120}
          className="h-11 flex-1"
        />
        <Input
          aria-label="New item price"
          type="number"
          inputMode="decimal"
          step="0.01"
          placeholder="Price"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          className={cn("h-11 w-24", discount && "text-destructive")}
        />
        <Button type="submit" className="h-11 w-11 p-0" aria-label="Add item" disabled={!name.trim() || !price}>
          <Plus />
        </Button>
      </div>
      <button
        type="button"
        aria-pressed={discount}
        onClick={() => setDiscount((d) => !d)}
        className={cn(
          "inline-flex h-11 items-center gap-2 self-end rounded-full border px-4 text-sm transition-colors",
          discount ? "border-destructive bg-destructive/10 font-medium text-destructive" : "text-muted-foreground",
        )}
      >
        <Minus className="h-4 w-4" aria-hidden="true" />
        Discount
      </button>
    </form>
  )
}
