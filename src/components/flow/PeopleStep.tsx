import * as React from "react"
import { Pencil, UserPlus, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { StepShell } from "@/components/flow/StepShell"
import { useBillStore } from "@/store/useBillStore"
import type { Person } from "@/types"

/** Step 2: who was there. Accepts one name, a pasted list, or a number. */
export function PeopleStep() {
  const people = useBillStore((s) => s.people)
  const addPeopleFromText = useBillStore((s) => s.addPeopleFromText)
  const setStep = useBillStore((s) => s.setStep)
  const [text, setText] = React.useState("")

  const add = () => {
    if (!text.trim()) return
    const { added, errors } = addPeopleFromText(text)
    for (const e of errors) toast.error(e)
    if (added > 0) setText("")
  }

  const n = people.length
  return (
    <StepShell
      title="Who was there?"
      description="Type or paste names, separated by commas."
      footer={
        <Button
          type="button"
          className="h-12 text-base"
          disabled={n === 0}
          onClick={() => setStep(3)}
        >
          Next · {n} {n === 1 ? "person" : "people"}
        </Button>
      }
    >
      <div className="flex flex-col gap-2">
        <label htmlFor="people-names" className="text-sm font-medium text-muted-foreground">
          Names
        </label>
        <div className="flex gap-2">
          <Input
            id="people-names"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault()
                add()
              }
            }}
            placeholder="Priya, Rahul, Amit…"
            autoComplete="off"
            className="h-11 text-base"
          />
          <Button type="button" className="h-11" onClick={add} disabled={!text.trim()}>
            <UserPlus />
            Add
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Just a number works too: “10”. You can rename people later.
        </p>
      </div>

      {n > 0 ? (
        <ul className="flex flex-wrap gap-2" aria-label="People on this bill">
          {people.map((p) => (
            <PersonChip key={p.id} person={p} />
          ))}
        </ul>
      ) : null}
    </StepShell>
  )
}

function PersonChip({ person }: { person: Person }) {
  const removePerson = useBillStore((s) => s.removePerson)
  const renamePerson = useBillStore((s) => s.renamePerson)
  const [editing, setEditing] = React.useState(false)
  const [draft, setDraft] = React.useState(person.name)

  const commit = () => {
    const result = renamePerson(person.id, draft)
    if (!result.ok) toast.error(result.error ?? "Could not rename.")
    setEditing(false)
  }

  if (editing) {
    return (
      <li>
        <Input
          autoFocus
          aria-label={`New name for ${person.name}`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault()
              commit()
            }
            if (e.key === "Escape") setEditing(false)
          }}
          maxLength={60}
          className="h-11 w-40"
        />
      </li>
    )
  }

  return (
    <li className="inline-flex items-center rounded-full border bg-card text-sm">
      <button
        type="button"
        onClick={() => {
          setDraft(person.name)
          setEditing(true)
        }}
        aria-label={`Rename ${person.name}`}
        className="inline-flex h-11 items-center gap-1.5 rounded-l-full pl-4 pr-2 hover:bg-accent"
      >
        <span className="max-w-[16ch] truncate">{person.name}</span>
        <Pencil className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => removePerson(person.id)}
        aria-label={`Remove ${person.name}`}
        className="inline-flex h-11 w-10 items-center justify-center rounded-r-full text-muted-foreground hover:bg-accent hover:text-destructive"
      >
        <X className="h-4 w-4" />
      </button>
    </li>
  )
}
