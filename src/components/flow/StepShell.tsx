import * as React from "react"

interface StepShellProps {
  title: string
  description?: React.ReactNode
  children?: React.ReactNode
  /** Primary actions, pinned to the bottom of the screen. */
  footer?: React.ReactNode
}

/** Shared frame for the four steps: heading, content, pinned actions. */
export function StepShell({ title, description, children, footer }: StepShellProps) {
  return (
    <section className="flex flex-col gap-5 pt-2">
      <div className="flex flex-col gap-1.5">
        <h1 tabIndex={-1} data-step-heading className="text-3xl font-semibold tracking-tight outline-none">
          {title}
        </h1>
        {description ? (
          <p className="text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {children}
      {footer ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 backdrop-blur-sm">
          <div className="mx-auto flex w-full max-w-xl flex-col gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
            {footer}
          </div>
        </div>
      ) : null}
    </section>
  )
}
