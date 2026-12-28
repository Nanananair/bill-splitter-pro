import type { PersonBreakdown } from "@/store/selectors"
import { formatMoney } from "@/lib/money"
import { lineLabel } from "@/lib/shareCard"
import { cn } from "@/lib/cn"

interface BreakdownLinesProps {
  lines: PersonBreakdown["lines"]
  currency: string
  /** Wrap long item names instead of cutting them off. */
  wrap?: boolean
}

/** What one person had, line by line. */
export function BreakdownLines({ lines, currency, wrap = false }: BreakdownLinesProps) {
  if (lines.length === 0) {
    return <p className="text-sm text-muted-foreground">Nothing on this bill yet.</p>
  }
  return (
    <ul className={cn("flex flex-col", wrap ? "gap-3" : "gap-1")}>
      {lines.map((line) => (
        <li key={line.itemId} className="flex justify-between gap-2 text-sm text-muted-foreground">
          <span className={wrap ? "min-w-0 break-words" : "truncate"}>{lineLabel(line)}</span>
          <span className={cn("shrink-0 font-mono tabular-nums", line.shareMinor < 0 && "text-destructive")}>
            {formatMoney(line.shareMinor, currency)}
          </span>
        </li>
      ))}
    </ul>
  )
}
