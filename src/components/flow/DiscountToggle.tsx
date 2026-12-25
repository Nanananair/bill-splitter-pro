import { Minus } from "lucide-react"
import { cn } from "@/lib/cn"

interface DiscountToggleProps {
  pressed: boolean
  onToggle: () => void
  "aria-label"?: string
}

/** Makes a price negative; phone number pads often have no minus key. */
export function DiscountToggle({ pressed, onToggle, "aria-label": ariaLabel }: DiscountToggleProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={ariaLabel}
      onClick={onToggle}
      className={cn(
        "inline-flex h-11 items-center gap-2 self-end rounded-full border px-4 text-sm transition-colors",
        pressed ? "border-destructive bg-destructive/10 font-medium text-destructive" : "text-muted-foreground",
      )}
    >
      <Minus className="h-4 w-4" aria-hidden="true" />
      Discount
    </button>
  )
}
