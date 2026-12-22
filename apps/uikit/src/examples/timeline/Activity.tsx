/**
 * Timeline example: an activity feed with relative times and a button that loads older events.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Avatar } from "@envoyos/ui/avatar"
import { Button } from "@envoyos/ui/button"
import {
  ChevronDownIcon,
  GitPullRequestIcon,
  MessageCircleIcon,
  PauseIcon,
  RocketIcon,
  UserPlusIcon
} from "@envoyos/ui/icons"
import {
  Timeline,
  TimelineConnector,
  TimelineDescription,
  TimelineItem,
  TimelineMarker,
  TimelineTime,
  TimelineTitle
} from "@envoyos/ui/timeline"

// The fixture's clock, so the relative times stay true to the dates below. An app passes Date.now().
const NOW = Date.parse("2026-12-07T14:32:00Z")

const RELATIVE = new Intl.RelativeTimeFormat("en", { style: "narrow" })

interface ActivityEvent {
  readonly title: string
  readonly date: string
  readonly detail: string
  readonly tone: "accent" | "warning" | "valid" | "neutral"
  readonly Icon: typeof MessageCircleIcon
  readonly actor: string
}

const RECENT: ReadonlyArray<ActivityEvent> = [
  {
    title: "Jonah Pierce commented",
    date: "2026-12-07T14:30:00Z",
    detail: "On the onboarding rewrite, 3 new comments",
    tone: "accent",
    Icon: MessageCircleIcon,
    actor: "Jonah Pierce"
  },
  {
    title: "Billing project paused",
    date: "2026-12-07T13:32:00Z",
    detail: "No new invoices will be created. Open invoices stay as they are.",
    tone: "warning",
    Icon: PauseIcon,
    actor: "Ana Silva"
  },
  {
    title: "Pull request merged",
    date: "2026-12-06T10:02:00Z",
    detail: "Tomás Reyes merged the typed retries change into main.",
    tone: "accent",
    Icon: GitPullRequestIcon,
    actor: "Tomás Reyes"
  },
  {
    title: "Version 2.4 released",
    date: "2026-12-04T09:15:00Z",
    detail: "Shipped to all workspaces, the biggest release this quarter.",
    tone: "valid",
    Icon: RocketIcon,
    actor: "Ana Silva"
  }
]

const OLDER: ReadonlyArray<ActivityEvent> = [
  {
    title: "Priya Nair joined",
    date: "2026-12-02T16:40:00Z",
    detail: "Invited by Ana Silva to the Design system project.",
    tone: "neutral",
    Icon: UserPlusIcon,
    actor: "Priya Nair"
  },
  {
    title: "Pull request opened",
    date: "2026-12-01T11:05:00Z",
    detail: "Rafael Costa proposed virtual rows for the invoices table.",
    tone: "accent",
    Icon: GitPullRequestIcon,
    actor: "Rafael Costa"
  }
]

function ago(date: string, now: number): string {
  const minutes = Math.round((Date.parse(date) - now) / 60_000)
  if (minutes > -60) return RELATIVE.format(minutes, "minute")

  const hours = Math.round(minutes / 60)
  if (hours > -24) return RELATIVE.format(hours, "hour")

  return RELATIVE.format(Math.round(hours / 24), "day")
}

/**
 * An activity feed with relative times and a button that loads older events.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Activity() {
  const [events, setEvents] = useState(RECENT)

  const loaded = events.length > RECENT.length

  return (
    <div className="flex w-full max-w-[440px] flex-col gap-5">
      <Timeline aria-label="Activity">
        {events.map(({ title, date, detail, tone, Icon, actor }) => (
          <TimelineItem key={title}>
            <TimelineMarker tone={tone}>
              <Icon aria-hidden="true" strokeWidth={2.4} />
            </TimelineMarker>
            <TimelineConnector />
            <TimelineTitle>{title}</TimelineTitle>
            <TimelineTime dateTime={date}>{ago(date, NOW)}</TimelineTime>
            <TimelineDescription>
              <span className="flex items-start gap-2">
                <Avatar name={actor} size="xs" className="mt-0.5" />
                {detail}
              </span>
            </TimelineDescription>
          </TimelineItem>
        ))}
      </Timeline>
      <Button
        variant="secondary"
        onClick={() => setEvents([...RECENT, ...OLDER])}
        disabled={loaded}
        className="self-start"
      >
        <ChevronDownIcon aria-hidden="true" />
        {loaded ? "No older activity" : "Load older"}
      </Button>
    </div>
  )
}
