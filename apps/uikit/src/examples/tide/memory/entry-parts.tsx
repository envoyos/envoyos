import { type ChangeEvent, type KeyboardEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react"

import { format } from "date-fns"
import * as DateTime from "effect/DateTime"
import { ShieldAlertIcon } from "lucide-react"
import type { CycleId } from "../../domain/Ids.ts"
import type { MemoryEntry } from "../../domain/memory/Memory.ts"

import { Badge } from "@envoyos/ui/badge"
import { Button } from "@envoyos/ui/button"
import { cn } from "@envoyos/ui/lib/cn"
import { Textarea } from "@envoyos/ui/textarea"
import { StandingBadges } from "../people/standing-badges.tsx"
import { fieldWords, kindWords, sourceWords } from "./memory-words.ts"

/** The most an entry's text holds: what the server keeps. */
const TEXT_LIMIT = 500

/**
 * The kind as a quiet label, with what the entry is about ("@envoy1084", "Post") beside it.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function EntryLabel({ entry, scopeLabel }: { readonly entry: MemoryEntry; readonly scopeLabel?: string }) {
  return (
    <p className="flex min-w-0 flex-wrap items-center gap-x-2 text-[12px] leading-4 font-medium text-fg-subtle">
      <span>{kindWords(entry)}</span>
      {scopeLabel === undefined ? null : <span className="min-w-0 truncate text-fg-muted">{scopeLabel}</span>}
    </p>
  )
}

/**
 * An entry's typed data, when it has some: pillars and what to avoid as chips, the goal and cadence in words, a circle
 * and the reply rule as badges ("Never reply" in the danger tone, "Careful" in warn). Draws nothing for text only.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function EntryData({ entry }: { readonly entry: MemoryEntry }) {
  const { data, field } = entry
  if (data === null || field === null) return null
  switch (data._tag) {
    case "pillars":
    case "avoid":
      return (
        <ul className="flex flex-wrap gap-1.5" aria-label={kindWords(entry)}>
          {data.values.map((value) => (
            <li key={value}>
              <Badge tone="outline" size="sm" className="font-medium">{value}</Badge>
            </li>
          ))}
        </ul>
      )
    case "circle":
      return <StandingBadges circle={data.name} reply={null} className="self-start" />
    case "reply":
      return <StandingBadges circle={null} reply={data.rule} className="self-start" />
    case "goal":
    case "cadence":
      return <p className="text-[14px] leading-5 font-medium text-fg">{fieldWords(field, data)}</p>
  }
}

/**
 * The line under an entry: where it came from in words, "Seen N times" for preferences and lessons backed more than
 * once, when a temporary fact ends, and a "From text on X" badge when any evidence holds text from X. `children` go
 * at its end: the row's own badges and actions.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function EntryMeta({ entry, weeklyCycles, children }: {
  readonly entry: MemoryEntry
  readonly weeklyCycles?: ReadonlySet<CycleId> | undefined
  readonly children?: ReactNode
}) {
  const seen = (entry.kind === "preference" || entry.kind === "lesson") && entry.seenCount > 1
  const untrusted = entry.evidence.some((item) => item.untrusted === true)
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] leading-[18px] text-fg-muted">
      <span>{sourceWords(entry, weeklyCycles)}</span>
      {seen ? <span>Seen {entry.seenCount} times</span> : null}
      {entry.expiresAt === null ?
        null :
        <span>Until {format(DateTime.toDateUtc(entry.expiresAt), "d MMM")}</span>}
      {untrusted ?
        (
          <Badge tone="paused" size="sm">
            <ShieldAlertIcon aria-hidden="true" />
            From text on X
          </Badge>
        ) :
        null}
      {children}
    </div>
  )
}

/**
 * The field an entry's text is changed in, focused as it opens: ⌘↩ saves the trimmed text, Esc cancels, and empty
 * text can't be saved.
 */
export function EntryField({ text: initial, saveLabel, onSave, onCancel, className }: {
  readonly text: string
  readonly saveLabel: string
  readonly onSave: (text: string) => unknown
  readonly onCancel: () => unknown
  readonly className?: string
}) {
  const [text, setText] = useState(initial)
  const field = useRef<HTMLTextAreaElement>(null)
  useEffect(() => field.current?.focus(), [])
  const write = useCallback((event: ChangeEvent<HTMLTextAreaElement>) => setText(event.target.value), [])
  const trimmed = text.trim()
  const save = useCallback(() => {
    if (trimmed !== "") onSave(trimmed)
  }, [onSave, trimmed])
  const keys = useCallback((event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Escape") {
      // Esc closes the field only, not a dialog or sheet around it.
      event.preventDefault()
      event.stopPropagation()
      onCancel()
      return
    }
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      save()
    }
  }, [onCancel, save])

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Textarea
        ref={field}
        aria-label="Entry"
        value={text}
        onChange={write}
        onKeyDown={keys}
        maxLength={TEXT_LIMIT}
        className="min-h-[64px] text-[15px] leading-[22px]"
      />
      <div className="flex items-center justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>
        <Button variant="primary" size="sm" onClick={save} disabled={trimmed === ""}>{saveLabel}</Button>
      </div>
    </div>
  )
}
