import { useBillStore } from "@/store/useBillStore"
import { selectUnassignedItems } from "@/store/selectors"
import { formatMoney } from "@/lib/money"

/** Items nobody is on aren't in anyone's total — say so, with their price. */
export function UnassignedNotice() {
  const currency = useBillStore((s) => s.currency)
  const unassigned = useBillStore(selectUnassignedItems)
  if (unassigned.length === 0) return null
  const faceValue = unassigned.reduce((sum, it) => sum + it.unitPriceMinor, 0)
  return (
    <p role="status" className="rounded-md bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
      {unassigned.length} {unassigned.length === 1 ? "item is" : "items are"} unassigned
      {" · "}
      {formatMoney(faceValue, currency)} at face value isn&apos;t counted.
    </p>
  )
}
