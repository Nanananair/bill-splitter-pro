import * as React from "react"
import { ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { StepShell } from "@/components/flow/StepShell"
import { BreakdownLines } from "@/components/flow/BreakdownLines"
import { fetchSharedBill, type Bill } from "@/lib/billLink"
import { formatMoney } from "@/lib/money"
import { selectBreakdown, selectTotals, selectUnassignedItems } from "@/store/selectors"
import { cn } from "@/lib/cn"

type State =
  | { status: "loading" | "missing" | "failed" }
  | { status: "ready"; bill: Bill }

const choiceKey = (id: string) => `bsp.shared.${id}`

/** Who to open on: the link's `?p=` first, then whoever this phone chose before. */
function initialChoice(id: string): string | null {
  const fromLink = new URLSearchParams(window.location.search).get("p")
  if (fromLink) return String(Number(fromLink) - 1)
  try {
    return localStorage.getItem(choiceKey(id))
  } catch {
    return null
  }
}

function remember(id: string, personId: string | null) {
  try {
    if (personId === null) localStorage.removeItem(choiceKey(id))
    else localStorage.setItem(choiceKey(id), personId)
  } catch {
    // Private browsing; they can pick again next time.
  }
}

/** A view-only copy of a bill, opened from a shared link. */
export function SharedBillPage({ id }: { id: string }) {
  const [state, setState] = React.useState<State>({ status: "loading" })
  const [attempt, setAttempt] = React.useState(0)

  React.useEffect(() => {
    let current = true
    setState({ status: "loading" })
    fetchSharedBill(id).then(
      (bill) => current && setState(bill ? { status: "ready", bill } : { status: "missing" }),
      () => current && setState({ status: "failed" }),
    )
    return () => {
      current = false
    }
  }, [id, attempt])

  return (
    <div className="min-h-svh bg-background text-foreground">
      <header className="border-b">
        <div className="mx-auto flex h-14 w-full max-w-xl items-center justify-between px-4">
          <span className="text-sm font-medium">Bill Splitter Pro</span>
          <a
            href="/"
            className="flex h-11 items-center text-sm text-muted-foreground underline-offset-4 hover:underline"
          >
            Split your own bill
          </a>
        </div>
      </header>
      <main className="mx-auto w-full max-w-xl px-4 pb-12 pt-4">
        {state.status === "loading" ? (
          <p role="status" className="pt-2 text-sm text-muted-foreground">
            Loading the bill…
          </p>
        ) : null}
        {state.status === "missing" ? (
          <StepShell
            title="This bill isn’t here"
            description="Shared bills are kept for 90 days. The link may have expired, or part of it may be missing. Ask whoever sent it for a new one."
          />
        ) : null}
        {state.status === "failed" ? (
          <StepShell title="Couldn’t load the bill" description="Check your connection and try again.">
            <Button type="button" className="h-12 text-base" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </Button>
          </StepShell>
        ) : null}
        {state.status === "ready" ? <SharedBill id={id} bill={state.bill} /> : null}
      </main>
    </div>
  )
}

function SharedBill({ id, bill }: { id: string; bill: Bill }) {
  const { currency } = bill
  const breakdowns = selectBreakdown(bill)
  const total = selectTotals(bill).grandTotalMinor
  const unassigned = selectUnassignedItems(bill).length
  const [choice, setChoice] = React.useState(() => initialChoice(id))
  const mine = breakdowns.find((b) => b.person.id === choice)
  const viewRef = React.useRef<HTMLDivElement>(null)

  const choose = (personId: string | null) => {
    remember(id, personId)
    // Drop ?p= so a reload keeps this choice rather than the link's.
    window.history.replaceState(null, "", window.location.pathname)
    setChoice(personId)
    window.scrollTo(0, 0)
  }

  const firstRender = React.useRef(true)
  React.useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    viewRef.current?.querySelector<HTMLElement>("[data-step-heading]")?.focus()
  }, [choice])

  const warning =
    unassigned > 0 ? (
      <p className="rounded-md bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
        {unassigned === 1
          ? "1 item wasn’t assigned to anyone, so it isn’t counted."
          : `${unassigned} items weren’t assigned to anyone, so they aren’t counted.`}
      </p>
    ) : null

  if (mine) {
    return (
      <div ref={viewRef}>
        <StepShell
          title={mine.person.name}
          description={`Your share of ${formatMoney(total, currency)}, split between ${breakdowns.length}`}
        >
          <p
            className={cn(
              "font-mono text-4xl font-semibold tabular-nums",
              mine.totalMinor < 0 && "text-destructive",
            )}
          >
            {formatMoney(mine.totalMinor, currency)}
          </p>
          <div className="rounded-xl border bg-card p-4">
            <BreakdownLines lines={mine.lines} currency={currency} wrap />
          </div>
          {warning}
          <Button type="button" variant="outline" className="h-12 text-base" onClick={() => choose(null)}>
            See everyone
          </Button>
        </StepShell>
      </div>
    )
  }

  return (
    <div ref={viewRef}>
      <StepShell
        title={formatMoney(total, currency)}
        description={`${breakdowns.length} ${breakdowns.length === 1 ? "person" : "people"} · tap your name to see what you had`}
      >
        {warning}
        <ul className="flex flex-col divide-y rounded-xl border bg-card">
          {breakdowns.map((b) => {
            const amount = formatMoney(b.totalMinor, currency)
            return (
              <li key={b.person.id}>
                <button
                  type="button"
                  aria-label={`${b.person.name}, ${amount}`}
                  onClick={() => choose(b.person.id)}
                  className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left"
                >
                  <span className="min-w-0 flex-1 truncate">{b.person.name}</span>
                  <span
                    className={cn(
                      "font-mono font-semibold tabular-nums",
                      b.totalMinor < 0 && "text-destructive",
                    )}
                  >
                    {amount}
                  </span>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
      </StepShell>
    </div>
  )
}
