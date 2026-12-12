import type { PersonStanding } from "@envoyos/tide-domain/people/Person"
import { UsersIcon } from "lucide-react"

import { Badge } from "../../badge.tsx"
import { cn } from "../../lib/cn.ts"
import { replyWords } from "../memory/memory-words.ts"

/**
 * Where a person stands with the owner: their circle as a badge, its name as written, and the reply rule when it isn't
 * "always" ("Never reply" in the danger tone, "Careful" in warn). Draws nothing when neither is set.
 */
export function StandingBadges({ circle, reply, className }: {
  readonly circle: PersonStanding["circle"]
  readonly reply: PersonStanding["reply"]
  readonly className?: string
}) {
  const replyLabel = reply === null ? null : replyWords(reply)
  if (circle === null && replyLabel === null) return null
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-1.5", className)}>
      {circle === null ? null : (
        <Badge tone="info" size="sm">
          <UsersIcon aria-hidden="true" />
          {circle}
        </Badge>
      )}
      {replyLabel === null
        ? null
        : <Badge tone={reply === "never" ? "danger" : "paused"} size="sm">{replyLabel}</Badge>}
    </span>
  )
}
