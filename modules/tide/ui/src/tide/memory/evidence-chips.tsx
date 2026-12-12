import type { MemoryEntry } from "@envoyos/tide-domain/memory/Memory"
import { ChartLineIcon, FileTextIcon, HistoryIcon, LightbulbIcon, MessageSquareTextIcon } from "lucide-react"

import { cn } from "../../lib/cn.ts"

type Evidence = MemoryEntry["evidence"][number]

export interface EvidenceChipsProps {
  readonly evidence: MemoryEntry["evidence"]
  /** Where each chip goes: a suggestion's sheet, a post's page, an Ask message. `null` draws it without a link. */
  readonly hrefOf: (item: Evidence) => string | null
  readonly className?: string
}

const KINDS = {
  suggestion: { label: "Suggestion", icon: <LightbulbIcon aria-hidden="true" /> },
  post: { label: "Post", icon: <FileTextIcon aria-hidden="true" /> },
  message: { label: "Message", icon: <MessageSquareTextIcon aria-hidden="true" /> },
  event: { label: "Event", icon: <HistoryIcon aria-hidden="true" /> },
  stat: { label: "Stat", icon: <ChartLineIcon aria-hidden="true" /> }
} as const

const CHIP =
  "inline-flex h-7 max-w-full min-w-0 items-center gap-1.5 rounded-full bg-bg-3 px-2.5 text-[12px] leading-4 text-fg-muted [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-icon"

/**
 * What an entry was learned from, a chip per item: its kind ("Suggestion", "Post", "Message", "Event", "Stat"), the
 * stat's name or the quote, each opening its record when `hrefOf` gives a place. Draws nothing without evidence.
 */
export function EvidenceChips({ evidence, hrefOf, className }: EvidenceChipsProps) {
  if (evidence.length === 0) return null
  return (
    <ul className={cn("flex flex-wrap gap-1.5", className)} aria-label="Evidence">
      {evidence.map((item, index) => {
        const kind = KINDS[item.type]
        const detail = item.type === "stat" ? item.id : item.quote
        const content = (
          <>
            {kind.icon}
            <span className="shrink-0 font-medium text-fg">{kind.label}</span>
            {detail === undefined ? null : <span className="min-w-0 truncate">{detail}</span>}
          </>
        )
        const href = hrefOf(item)
        return (
          // Evidence has no id of its own and never reorders: its place is its key.
          // oxlint-disable-next-line react/no-array-index-key
          <li key={index} className="max-w-[min(100%,320px)] min-w-0">
            {href === null ?
              <span className={CHIP}>{content}</span> :
              (
                <a
                  href={href}
                  className={cn(CHIP, "transition-colors duration-150 hover:bg-bg-3-hover hover:text-fg focus-ring")}
                >
                  {content}
                </a>
              )}
          </li>
        )
      })}
    </ul>
  )
}
