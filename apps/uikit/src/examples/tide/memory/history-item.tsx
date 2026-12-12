import { format } from "date-fns"
import * as DateTime from "effect/DateTime"
import type { MemoryEvent, MemoryEventData } from "../../domain/memory/Events.ts"

import { cn } from "@envoyos/ui/lib/cn"
import { authorWords } from "./memory-words.ts"

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface HistoryItemProps {
  readonly event: MemoryEvent
  /** The entry's text now, so the change reads with what it was about. */
  readonly entryText: string
  readonly className?: string
}

const times = (count: number) => count === 1 ? "once" : `${count} times`

/** What happened, as the start of a sentence, and the words that go under it, if any. */
const changeWords = (data: MemoryEventData): { readonly what: string; readonly detail: string | null } => {
  switch (data.kind) {
    case "created":
      return { what: data.status === "proposed" ? "Proposed" : "Added", detail: null }
    case "reinforced":
      return { what: "Seen again", detail: `Seen ${times(data.seenCount)} now` }
    case "contradicted":
      return { what: "Contradicted", detail: `Seen ${times(data.seenCount)} now` }
    case "edited":
      return { what: "Edited", detail: `Was: ${data.before.text}` }
    case "promoted":
      return { what: "Accepted", detail: null }
    case "demoted":
      return { what: "Returned to proposals", detail: null }
    case "rejected":
      return { what: "Rejected", detail: data.why }
    case "retireProposed":
      return { what: "Proposed for retiring", detail: data.why }
    case "retired":
      return { what: data.supersededBy === null ? "Retired" : "Replaced", detail: data.why }
    case "restored":
      return { what: "Restored", detail: null }
    case "expired":
      return { what: data.reason === "untouched" ? "Expired, never answered" : "Expired", detail: null }
  }
}

/**
 * One change in memory's history: what happened and who did it ("Edited by you"), when, the entry's text, and what
 * it said before or why, when the change says.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function HistoryItem({ event, entryText, className }: HistoryItemProps) {
  const { what, detail } = changeWords(event.data)
  const at = DateTime.toDateUtc(event.at)
  return (
    <article
      className={cn("flex flex-col gap-1 py-3 not-last:shadow-[inset_0_-1px_0_var(--color-hairline)]", className)}
    >
      <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-[13px] leading-[18px]">
        <span className="font-medium text-fg">{what} {authorWords(event.by)}</span>
        <time dateTime={at.toISOString()} className="text-fg-subtle tabular">{format(at, "d MMM, HH:mm")}</time>
      </p>
      <p className="line-clamp-2 text-[14px] leading-5 text-fg-muted [overflow-wrap:anywhere]">{entryText}</p>
      {detail === null ?
        null :
        (
          <p className="text-[13px] leading-[18px] text-fg-subtle whitespace-pre-wrap [overflow-wrap:anywhere]">
            {detail}
          </p>
        )}
    </article>
  )
}
