import * as React from "react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useBillStore } from "@/store/useBillStore"
import { COMMON_CURRENCIES } from "@/lib/currency"

/** Small currency picker; the scan usually sets it already. */
export function CurrencyChip() {
  const currency = useBillStore((s) => s.currency)
  const setCurrency = useBillStore((s) => s.setCurrency)
  const options = React.useMemo(
    () => Array.from(new Set([currency, ...COMMON_CURRENCIES])),
    [currency],
  )
  return (
    <Select value={currency} onValueChange={setCurrency}>
      <SelectTrigger aria-label="Currency" className="h-11 w-24 rounded-full text-sm">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((code) => (
          <SelectItem key={code} value={code}>
            {code}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
