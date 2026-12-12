import type { ReactNode } from "react"

import { CircleAlertIcon, CircleCheckIcon, CircleSlashIcon, RotateCcwIcon } from "lucide-react"
import type { Angle } from "../../domain/ask/Angles.ts"
import type { MemoryEntry } from "../../domain/memory/Memory.ts"

import { Button } from "@envoyos/ui/button"
import { cn } from "@envoyos/ui/lib/cn"
import { Spinner } from "@envoyos/ui/spinner"

/** A tool the model used, in words: "Read the post and 12 replies". */
export interface AskToolLine {
  readonly id: string
  readonly words: string
  readonly state: "running" | "done" | "failed"
}

/**
 * A part of Tide's turn, in the order it arrived: text, the tools it used, angles, or a memory to save.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export type AskBlock =
  | { readonly _tag: "Text"; readonly id: string; readonly text: string }
  | { readonly _tag: "Tools"; readonly id: string; readonly rows: ReadonlyArray<AskToolLine> }
  | { readonly _tag: "Angles"; readonly id: string; readonly angles: ReadonlyArray<Angle> }
  | { readonly _tag: "Proposal"; readonly id: string; readonly entry: MemoryEntry }

/**
 * A turn of the conversation: what you said, or Tide's answer with how it ended.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export type AskTurnView =
  | { readonly _tag: "You"; readonly id: string; readonly text: string }
  | {
    readonly _tag: "Tide"
    readonly id: string
    readonly blocks: ReadonlyArray<AskBlock>
    /** `interrupted`: cut off before its end (stopped, or the connection dropped). */
    readonly status: "streaming" | "done" | "error" | "interrupted"
    readonly error: string | null
  }

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface AskThreadProps {
  readonly turns: ReadonlyArray<AskTurnView>
  readonly renderAngle: (angle: Angle) => ReactNode
  /** A memory Ask proposed, drawn under "Save this?". */
  readonly renderProposal: (entry: MemoryEntry) => ReactNode
  /** Sends the last message again, offered under a turn that failed. */
  readonly onRetry?: () => unknown
  readonly className?: string
}

const STATES = {
  running: <Spinner size={14} className="text-icon" />,
  done: <CircleCheckIcon aria-hidden="true" className="size-3.5 shrink-0 text-icon" />,
  failed: <CircleAlertIcon aria-hidden="true" className="size-3.5 shrink-0 text-warning-fg" />
} as const

function Tools({ rows }: { readonly rows: ReadonlyArray<AskToolLine> }) {
  return (
    <ul className="flex flex-col gap-1">
      {rows.map((row) => (
        <li
          key={row.id}
          data-state={row.state}
          className="flex h-5 min-w-0 items-center gap-2 text-[13px] leading-[18px] text-fg-muted"
        >
          {STATES[row.state]}
          <span className="truncate">{row.words}</span>
        </li>
      ))}
    </ul>
  )
}

function Block({ block, streaming, renderAngle, renderProposal }: {
  readonly block: AskBlock
  /** The last block of a turn still streaming: its text shows a caret. */
  readonly streaming: boolean
  readonly renderAngle: AskThreadProps["renderAngle"]
  readonly renderProposal: AskThreadProps["renderProposal"]
}) {
  switch (block._tag) {
    case "Text":
      return (
        <p
          className={cn(
            "text-[15px] leading-[22px] whitespace-pre-wrap text-fg text-pretty [overflow-wrap:anywhere]",
            streaming &&
              "after:ms-0.5 after:inline-block after:h-4 after:w-1.5 after:translate-y-0.5 after:animate-pulse after:rounded-[2px] after:bg-fg-muted after:content-['']"
          )}
        >
          {block.text}
        </p>
      )
    case "Tools":
      return <Tools rows={block.rows} />
    case "Angles":
      return (
        <div data-slot="ask-angles" className="flex flex-col gap-3">
          {block.angles.map((angle) => <div key={angle.id}>{renderAngle(angle)}</div>)}
        </div>
      )
    case "Proposal":
      return (
        <section aria-label="Save this?" className="flex flex-col gap-2">
          <h3 className="text-[13px] leading-[18px] font-semibold text-fg">Save this?</h3>
          {renderProposal(block.entry)}
        </section>
      )
  }
}

function Ending({ turn, onRetry }: {
  readonly turn: Extract<AskTurnView, { _tag: "Tide" }>
  readonly onRetry: (() => unknown) | undefined
}) {
  if (turn.status === "streaming" && turn.blocks.length === 0) {
    return (
      <p className="flex h-5 items-center gap-2 text-[13px] leading-[18px] text-fg-muted">
        <Spinner size={14} className="text-icon" />
        Thinking
      </p>
    )
  }
  if (turn.status === "interrupted") {
    return (
      <p className="flex items-center gap-2 text-[13px] leading-[18px] text-fg-muted">
        <CircleSlashIcon aria-hidden="true" className="size-3.5 shrink-0 text-icon" />
        Stopped before it finished.
      </p>
    )
  }
  if (turn.status !== "error") return null
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[14px] leading-5 text-fg">
      <CircleAlertIcon aria-hidden="true" className="size-4 shrink-0 text-danger-fg" />
      <span className="min-w-0 flex-1 text-pretty">{turn.error}</span>
      {onRetry === undefined ? null : (
        <Button variant="outline" size="xs" onClick={onRetry}>
          <RotateCcwIcon aria-hidden="true" />
          Try again
        </Button>
      )}
    </div>
  )
}

/**
 * A conversation with Ask tide: your messages on the right; Tide's turns on the left, each in the order it arrived
 * (the tools it used as quiet lines, its text, angle cards, "Save this?"), then how it ended. A turn only ever grows at
 * its end, so text streaming in never moves what is above it.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function AskThread({ turns, renderAngle, renderProposal, onRetry, className }: AskThreadProps) {
  return (
    <ol aria-label="Conversation" className={cn("flex flex-col gap-6", className)}>
      {turns.map((turn, index) =>
        turn._tag === "You" ?
          (
            <li key={turn.id} data-slot="ask-you" className="flex justify-end">
              <p className="max-w-[85%] rounded-[18px] rounded-ee-[6px] bg-bg-3 px-3.5 py-2 text-[15px] leading-[22px] whitespace-pre-wrap text-fg [overflow-wrap:anywhere]">
                <span className="sr-only">You:</span>
                {turn.text}
              </p>
            </li>
          ) :
          (
            <li
              key={turn.id}
              data-slot="ask-tide"
              data-status={turn.status}
              aria-busy={turn.status === "streaming"}
              className="flex flex-col gap-3"
            >
              <span className="sr-only">Tide:</span>
              {turn.blocks.map((block, at) => (
                <Block
                  key={block.id}
                  block={block}
                  streaming={turn.status === "streaming" && at === turn.blocks.length - 1}
                  renderAngle={renderAngle}
                  renderProposal={renderProposal}
                />
              ))}
              <Ending turn={turn} onRetry={index === turns.length - 1 ? onRetry : undefined} />
            </li>
          )
      )}
    </ol>
  )
}
