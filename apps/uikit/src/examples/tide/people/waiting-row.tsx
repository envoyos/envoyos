import type { ReactNode } from "react"

import { CheckIcon, ExternalLinkIcon, SparklesIcon } from "lucide-react"
import type { PersonStanding } from "../../domain/people/Person.ts"

import { Button, buttonVariants } from "@envoyos/ui/button"
import { cn } from "@envoyos/ui/lib/cn"
import { AccountAvatar, type AccountRef } from "../account-avatar.tsx"
import { PersonChip } from "./person-chip.tsx"

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface WaitingRowProps {
  readonly person: { readonly handle: string; readonly name: string; readonly avatarUrl: string | null }
  readonly standing: PersonStanding
  /** Since when they wait for an answer. */
  readonly waitingSince: Date
  /** What they wrote that waits for the answer, shown as one quoted line. */
  readonly text: string
  /** Their post on X. */
  readonly postUrl: string
  /** Their page in tide. */
  readonly href?: string
  /** The account they wait on, shown when the list holds more than one. */
  readonly account?: AccountRef
  /** The reply tide already drafted for that post, as a suggestion row. */
  readonly reply?: ReactNode
  /** Opens Ask on their post; no Ask button without it. */
  readonly onAsk?: () => void
  /** Says they need no answer. */
  readonly onDone: () => void
  readonly className?: string
}

/**
 * Someone waiting for an answer: who they are (with their circle and how long they've waited), what they wrote as one
 * quoted line, the reply already drafted when there is one, then Ask, Open in X and Done. The buttons wrap under the
 * line on a narrow screen.
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function WaitingRow({
  person,
  standing,
  waitingSince,
  text,
  postUrl,
  href,
  account,
  reply,
  onAsk,
  onDone,
  className
}: WaitingRowProps) {
  // One line of what they wrote: line breaks would leave the clamped lines blank.
  const line = text.replace(/\s+/g, " ").trim()
  return (
    <article
      data-slot="waiting-row"
      aria-label={`@${person.handle} is waiting${account === undefined ? "" : ` on @${account.handle}`}`}
      className={cn("flex flex-col gap-2.5 px-4 py-3.5", className)}
    >
      <div className="flex min-w-0 items-start gap-2">
        <PersonChip
          person={person}
          standing={standing}
          waitingSince={waitingSince}
          size="sm"
          className="min-w-0 flex-1"
          {...(href === undefined ? {} : { href })}
        />
        {account === undefined ? null : <AccountAvatar account={account} size="xs" className="mt-1 shrink-0" />}
      </div>
      <blockquote className="line-clamp-2 border-s-2 border-hairline ps-3 text-[14px] leading-5 text-pretty text-fg-muted">
        {line === "" ? "A post with no text" : line}
      </blockquote>
      {reply === undefined || reply === null ? null : <div className="-mx-4">{reply}</div>}
      <div className="flex flex-wrap items-center gap-1.5">
        {onAsk === undefined ? null : (
          <Button variant="ghost" size="xs" onClick={onAsk}>
            <SparklesIcon aria-hidden="true" />
            Ask
          </Button>
        )}
        <a
          href={postUrl}
          target="_blank"
          rel="noreferrer"
          className={buttonVariants({ variant: "ghost", size: "xs" })}
        >
          <ExternalLinkIcon aria-hidden="true" />
          Open in X
        </a>
        <Button variant="secondary" size="xs" onClick={onDone} className="ms-auto">
          <CheckIcon aria-hidden="true" />
          Done
        </Button>
      </div>
    </article>
  )
}
