import * as React from "react"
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
  const mainRef = React.useRef<HTMLElement>(null)
  const firstRender = React.useRef(true)

  // A new step replaces the whole screen: move focus to its heading so
  // keyboard and screen-reader users land on (and hear) the new question.
  React.useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    mainRef.current?.querySelector<HTMLElement>("[data-step-heading]")?.focus()
  }, [step])

  return (
    <div className="min-h-svh bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 w-full max-w-xl items-center justify-between px-4">
          <StepNav />
          <AppMenu />
        </div>
      </header>
      <main ref={mainRef} className="mx-auto w-full max-w-xl px-4 pb-48 pt-4">
        <Screen />
      </main>
      <Toaster richColors closeButton position="top-center" theme="system" />
    </div>
  )
}
