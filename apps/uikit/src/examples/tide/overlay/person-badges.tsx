import { HourglassIcon } from "lucide-react"
import type { PersonStanding } from "../../domain/people/Person.ts"

import { Badge } from "@envoyos/ui/badge"
import { cn } from "@envoyos/ui/lib/cn"
import { StandingBadges } from "../people/standing-badges.tsx"

const HOUR_MS = 3_600_000

// How long someone has waited, as short as a badge needs: "1 h" under a day, then whole days.
const waitedOf = (since: Date, now: Date) => {
  const hours = Math.max(1, Math.floor((now.getTime() - since.getTime()) / HOUR_MS))
  return hours < 24 ? `${hours} h` : `${Math.floor(hours / 24)} d`
}

export interface PersonBadgesProps {
  readonly circle: PersonStanding["circle"]
  readonly reply: PersonStanding["reply"]
  /** Since when they have waited for an answer from one of the accounts, the longest; `null` when they don't. */
  readonly waitingSince: Date | null
  readonly now: Date
  readonly className?: string
}

/**
 * Where a person stands, beside their name in X (a profile or a hover card): their circle, the reply rule, and
 * "Waiting 2 d" when they wait for an answer. Draws nothing when tide holds none of it.
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function PersonBadges({ circle, reply, waitingSince, now, className }: PersonBadgesProps) {
  const standing = circle !== null || (reply !== null && reply !== "always")
  if (!standing && waitingSince === null) return null
  return (
    <span data-slot="person-badges" className={cn("inline-flex flex-wrap items-center gap-1.5", className)}>
      <StandingBadges circle={circle} reply={reply} />
      {waitingSince === null ? null : (
        <Badge tone="accent" size="sm">
          <HourglassIcon aria-hidden="true" />
          Waiting {waitedOf(waitingSince, now)}
        </Badge>
      )}
    </span>
  )
}
