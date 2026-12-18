import { Toaster } from "sonner"
import { StepNav } from "@/components/flow/StepNav"
import { AppMenu } from "@/components/flow/AppMenu"
import { SnapStep } from "@/components/flow/SnapStep"
import { PeopleStep } from "@/components/flow/PeopleStep"
import { ItemsStep } from "@/components/flow/ItemsStep"
import { ShareStep } from "@/components/flow/ShareStep"
import { useBillStore } from "@/store/useBillStore"

const STEP_SCREENS = {
  1: SnapStep,
  2: PeopleStep,
  3: ItemsStep,
  4: ShareStep,
} as const

export function App() {
  const step = useBillStore((s) => s.step)
  const Screen = STEP_SCREENS[step] ?? SnapStep

  return (
    <div className="min-h-svh bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 w-full max-w-xl items-center justify-between px-4">
          <StepNav />
          <AppMenu />
        </div>
      </header>
      <main className="mx-auto w-full max-w-xl px-4 pb-48 pt-4">
        <Screen />
      </main>
      <Toaster richColors closeButton position="top-center" theme="system" />
    </div>
  )
}
