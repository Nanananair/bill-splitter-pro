import { ChevronLeft } from "lucide-react"
import { useBillStore } from "@/store/useBillStore"
import type { Step } from "@/types"
import { cn } from "@/lib/cn"

const STEPS: { step: Step; label: string }[] = [
  { step: 1, label: "Snap" },
  { step: 2, label: "People" },
  { step: 3, label: "Items" },
  { step: 4, label: "Share" },
]

/** Back button plus four progress dots; any dot jumps to its step. */
export function StepNav() {
  const step = useBillStore((s) => s.step)
  const setStep = useBillStore((s) => s.setStep)

  return (
    <div className="flex items-center gap-2">
      {step > 1 ? (
        <button
          type="button"
          onClick={() => setStep((step - 1) as Step)}
          aria-label="Back"
          className="-ml-2 inline-flex h-11 w-11 items-center justify-center rounded-md hover:bg-accent"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
      ) : (
        <span className="-ml-2 h-11 w-11" aria-hidden="true" />
      )}
      <nav aria-label="Steps" className="flex items-center">
        {STEPS.map(({ step: s, label }) => (
          <button
            key={s}
            type="button"
            onClick={() => setStep(s)}
            aria-label={`Go to step ${s}: ${label}`}
            aria-current={s === step ? "step" : undefined}
            className="inline-flex h-11 items-center px-1"
          >
            <span
              className={cn(
                "block h-1.5 rounded-full transition-all",
                s === step ? "w-6 bg-primary" : "w-1.5",
                s < step ? "bg-primary" : s > step ? "bg-muted-foreground/30" : "",
              )}
            />
          </button>
        ))}
      </nav>
    </div>
  )
}
