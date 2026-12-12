import { useState } from "react"

import { ClockIcon } from "lucide-react"
import type { PersonStanding } from "../../domain/people/Person.ts"

import { Avatar } from "@envoyos/ui/avatar"
import { Badge } from "@envoyos/ui/badge"
import { cn } from "@envoyos/ui/lib/cn"
import { avatarSource } from "../post/media-sources.ts"
import { postAge } from "../time-words.ts"
import { RelationshipBadges, type Standing } from "./relationship-badges.tsx"
import { StandingBadges } from "./standing-badges.tsx"

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface PersonChipProps {
  readonly person: { readonly handle: string; readonly name: string; readonly avatarUrl: string | null }
  /** Their circle and reply rule; `null` or left out draws neither. */
  readonly standing?: PersonStanding | null
  /** How they stand towards each of the owner's accounts on X. */
  readonly standings?: ReadonlyArray<Standing>
  /** Since when they wait for an answer. */
  readonly waitingSince?: Date | null
  /** Where their name goes: their page in tide. */
  readonly href?: string
  readonly size?: "sm" | "md"
  readonly className?: string
}

const DAY = 86_400_000

// "Waiting 5h" within a day, then whole days ("Waiting 2d"): a week is as long as anyone waits on the list.
const waitingWords = (since: Date, now: Date): string => {
  const days = Math.floor((now.getTime() - since.getTime()) / DAY)
  if (days >= 1) return `Waiting ${days}d`
  const age = postAge(since, now)
  return age === "now" ? "Waiting" : `Waiting ${age}`
}

/**
 * A person in a row: avatar, name and handle, then where they stand with the owner (circle, reply rule), their ties
 * to the owner's accounts when given, and how long they have waited for an answer. The badges wrap under the name on
 * a narrow screen.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function PersonChip({
  person,
  standing = null,
  standings,
  waitingSince = null,
  href,
  size = "md",
  className
}: PersonChipProps) {
  const [opened] = useState(() => new Date())
  const pixels = size === "sm" ? 28 : 36
  return (
    <div className={cn("flex max-w-full min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1.5", className)}>
      <span className="flex min-w-0 items-center gap-2.5">
        <Avatar
          name={person.name}
          size={size}
          {...(person.avatarUrl === null ? {} : { src: avatarSource(person.avatarUrl, pixels) })}
        />
        <span
          className={cn(
            "flex min-w-0",
            size === "sm" ? "items-baseline gap-1.5 text-[14px] leading-5" : "flex-col text-[15px] leading-5"
          )}
        >
          {href === undefined ?
            <span className="truncate font-semibold text-fg">{person.name}</span> :
            (
              <a href={href} className="truncate rounded-[3px] font-semibold text-fg hover:underline focus-ring">
                {person.name}
              </a>
            )}
          <span className={cn("truncate text-fg-muted", size === "md" && "text-[14px]")}>@{person.handle}</span>
        </span>
      </span>
      <StandingBadges circle={standing?.circle ?? null} reply={standing?.reply ?? null} />
      {standings === undefined ? null : <RelationshipBadges standings={standings} />}
      {waitingSince === null ?
        null :
        (
          <Badge size="sm">
            <ClockIcon aria-hidden="true" />
            {waitingWords(waitingSince, opened)}
          </Badge>
        )}
    </div>
  )
}
