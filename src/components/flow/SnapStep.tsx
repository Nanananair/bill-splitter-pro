import * as React from "react"
import { Camera, ImageIcon, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { StepShell } from "@/components/flow/StepShell"
import { useBillStore } from "@/store/useBillStore"
import { fileToResizedDataUrl, parseReceipt } from "@/lib/api"
import { toMinor } from "@/lib/money"
import { isValidCurrency } from "@/lib/currency"

/** Step 1: photograph the receipt. Items go straight onto the bill. */
export function SnapStep() {
  const currency = useBillStore((s) => s.currency)
  const setCurrency = useBillStore((s) => s.setCurrency)
  const addScannedItems = useBillStore((s) => s.addScannedItems)
  const setStep = useBillStore((s) => s.setStep)
  const peopleCount = useBillStore((s) => s.people.length)
  const itemCount = useBillStore((s) => s.items.length)
  const [scanning, setScanning] = React.useState(false)

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    setScanning(true)
    try {
      const image = await fileToResizedDataUrl(file)
      const result = await parseReceipt(image)
      if (result.currency && isValidCurrency(result.currency)) {
        setCurrency(result.currency)
      }
      const target = result.currency && isValidCurrency(result.currency) ? result.currency : currency
      const { added } = addScannedItems(
        result.items.map((it) => ({ name: it.name, priceMinor: toMinor(it.price, target) })),
      )
      if (added === 0) {
        toast.warning("No items detected. Try a sharper photo.")
        return
      }
      toast.success(`Found ${added} item${added === 1 ? "" : "s"}.`)
      setStep(useBillStore.getState().people.length > 0 ? 3 : 2)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Scan failed")
    } finally {
      setScanning(false)
    }
  }

  const icon = (Icon: typeof Camera) =>
    scanning ? <Loader2 className="animate-spin" /> : <Icon />

  return (
    <StepShell
      title="Snap the receipt"
      description="We'll read every item and price. You'll check them in a moment."
      footer={
        <>
          <Button asChild className="h-12 text-base" disabled={scanning}>
            <label className="cursor-pointer">
              {icon(Camera)}
              {scanning ? "Reading receipt…" : "Take photo"}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                aria-label="Take photo"
                onChange={onPick}
                disabled={scanning}
              />
            </label>
          </Button>
          <Button asChild variant="outline" className="h-11" disabled={scanning}>
            <label className="cursor-pointer">
              {icon(ImageIcon)}
              Choose from photos
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                aria-label="Choose from photos"
                onChange={onPick}
                disabled={scanning}
              />
            </label>
          </Button>
          <Button
            type="button"
            variant="link"
            className="h-11"
            onClick={() => setStep(peopleCount > 0 ? 3 : 2)}
          >
            Type items in instead
          </Button>
        </>
      }
    >
      <div className="flex aspect-[4/5] max-h-[45svh] items-center justify-center rounded-2xl border-2 border-dashed border-border bg-muted/30">
        <Camera className="h-12 w-12 text-muted-foreground" aria-hidden="true" />
      </div>
      {itemCount > 0 ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-2">
          <span className="text-sm">
            {itemCount} item{itemCount === 1 ? "" : "s"} on this bill
          </span>
          <Button type="button" variant="ghost" className="h-11" onClick={() => setStep(peopleCount > 0 ? 3 : 2)}>
            Continue
          </Button>
        </div>
      ) : null}
    </StepShell>
  )
}
