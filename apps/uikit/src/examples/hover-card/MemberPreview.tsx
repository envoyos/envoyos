/**
 * Hover card example: a mention that previews the member's profile.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"
import { Badge } from "@envoyos/ui/badge"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@envoyos/ui/hover-card"
import { CalendarIcon } from "@envoyos/ui/icons"

const STATS = [
  ["Projects", "3"],
  ["Open tasks", "12"],
  ["Last active", "2 hours ago"]
] as const

/**
 * A mention that previews the member's profile.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function MemberPreview() {
  return (
    <div className="max-w-[420px] text-center text-[17px] leading-[26px] text-fg-muted">
      Assigned to{" "}
      <HoverCard>
        <HoverCardTrigger href="#priya">@priya</HoverCardTrigger>
        <HoverCardContent>
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <Avatar name="Priya Nair" size="lg" />
              <div className="min-w-0">
                <p className="flex items-center gap-2 font-semibold tracking-[-0.01em]">
                  Priya Nair
                  <Badge size="sm" tone="live" dot>
                    Online
                  </Badge>
                </p>
                <p className="text-sm text-fg-muted">Design engineer</p>
              </div>
            </div>
            <dl className="flex flex-col gap-2 text-sm">
              {STATS.map(([key, value]) => (
                <div key={key} className="flex items-center justify-between gap-4">
                  <dt className="text-fg-subtle">{key}</dt>
                  <dd className="font-medium tabular">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="flex items-center gap-1.5 text-[13px] text-fg-muted">
              <CalendarIcon aria-hidden="true" className="size-3.5" />
              Joined March 2024
            </p>
          </div>
        </HoverCardContent>
      </HoverCard>{" "}
      for review, due on Friday afternoon.
    </div>
  )
}
