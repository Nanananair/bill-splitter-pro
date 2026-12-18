import * as React from "react"
import { Plus } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useBillStore } from "@/store/useBillStore"
import { toMinor } from "@/lib/money"

/** Add an item by hand. A negative price is a discount. */
export function AddItemRow() {
  const currency = useBillStore((s) => s.currency)
  const addItem = useBillStore((s) => s.addItem)
  const [name, setName] = React.useState("")
  const [price, setPrice] = React.useState("")

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const result = addItem({ name, unitPriceMinor: toMinor(Number(price), currency) })
    if (!result.ok) {
      toast.error(result.error ?? "Could not add item")
      return
    }
    setName("")
    setPrice("")
  }

  return (
    <form onSubmit={submit} className="flex items-center gap-2 rounded-xl border border-dashed p-2">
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
        className="h-11 w-24"
      />
      <Button type="submit" className="h-11 w-11 p-0" aria-label="Add item" disabled={!name.trim() || !price}>
        <Plus />
      </Button>
    </form>
  )
}
