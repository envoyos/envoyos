import { useCallback, useState } from "react"

import { Avatar } from "@envoyos/tide-ui/avatar"
import { Button } from "@envoyos/tide-ui/button"
import {
  Timeline,
  TimelineConnector,
  TimelineDescription,
  TimelineItem,
  TimelineMarker,
  TimelineTime,
  TimelineTitle
} from "@envoyos/tide-ui/timeline"
import { toast } from "@envoyos/tide-ui/toast"
import {
  CheckIcon,
  ChevronDownIcon,
  CircleAlertIcon,
  ClockIcon,
  GitPullRequestIcon,
  MessageCircleIcon,
  PauseIcon,
  RocketIcon,
  RotateCcwIcon,
  UserPlusIcon
} from "lucide-react"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { avatar } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Timeline",
  group: "Display",
  order: 11,
  lead: "A vertical feed of events.",
  uses: ["@ui-sdk/react/timeline"]
}

interface ActivityEvent {
  readonly title: string
  readonly time: string
  readonly date: string
  readonly detail: string
  readonly tone: "accent" | "warning" | "valid" | "neutral"
  readonly Icon: typeof CheckIcon
  readonly actor: { readonly name: string; readonly username: string }
}

const ACTIVITY: ReadonlyArray<ActivityEvent> = [
  {
    title: "Lee Robinson commented",
    time: "2m",
    date: "2026-12-07T14:30",
    detail: "On the onboarding rewrite, 3 new comments",
    tone: "accent",
    Icon: MessageCircleIcon,
    actor: { name: "Lee Robinson", username: "leerob" }
  },
  {
    title: "Billing project paused",
    time: "1h",
    date: "2026-12-07T13:32",
    detail: "No new invoices will be created. Open invoices stay as they are.",
    tone: "warning",
    Icon: PauseIcon,
    actor: { name: "Guillermo Rauch", username: "rauchg" }
  },
  {
    title: "Pull request merged",
    time: "1d",
    date: "2026-12-06T10:02",
    detail: "Dan Abramov merged the typed retries change into main.",
    tone: "accent",
    Icon: GitPullRequestIcon,
    actor: { name: "Dan Abramov", username: "gaearon" }
  },
  {
    title: "Version 2.4 released",
    time: "3d",
    date: "2026-12-04T09:15",
    detail: "Shipped to all workspaces, the biggest release this quarter.",
    tone: "valid",
    Icon: RocketIcon,
    actor: { name: "Guillermo Rauch", username: "rauchg" }
  }
]

const OLDER: ReadonlyArray<ActivityEvent> = [
  {
    title: "Emil Kowalski joined",
    time: "5d",
    date: "2026-12-02T16:40",
    detail: "Invited by shadcn to the Design system project.",
    tone: "neutral",
    Icon: UserPlusIcon,
    actor: { name: "Emil Kowalski", username: "emilkowalski" }
  },
  {
    title: "Pull request opened",
    time: "6d",
    date: "2026-12-01T11:05",
    detail: "Tanner Linsley proposed virtual rows for the invoices table.",
    tone: "accent",
    Icon: GitPullRequestIcon,
    actor: { name: "Tanner Linsley", username: "tannerlinsley" }
  }
]

function Activity() {
  const [events, setEvents] = useState(ACTIVITY)
  const older = events.length > ACTIVITY.length
  const loadOlder = useCallback(() => setEvents([...ACTIVITY, ...OLDER]), [])
  return (
    <div className="flex w-full max-w-[440px] flex-col gap-5">
      <Timeline aria-label="Activity">
        {events.map(({ title, time, date, detail, tone, Icon, actor }) => (
          <TimelineItem key={title}>
            <TimelineMarker tone={tone}>
              <Icon aria-hidden="true" strokeWidth={2.4} />
            </TimelineMarker>
            <TimelineConnector />
            <TimelineTitle>{title}</TimelineTitle>
            <TimelineTime dateTime={date}>{time}</TimelineTime>
            <TimelineDescription>
              <span className="flex items-start gap-2">
                <Avatar name={actor.name} src={avatar(actor.username)} size="xs" className="mt-0.5" />
                {detail}
              </span>
            </TimelineDescription>
          </TimelineItem>
        ))}
      </Timeline>
      <Button variant="secondary" onClick={loadOlder} disabled={older} className="self-start">
        <ChevronDownIcon aria-hidden="true" />
        {older ? "No older activity" : "Load older"}
      </Button>
    </div>
  )
}

const SETUP = ["Create your workspace", "Invite your team", "Connect a payment method"] as const

function Setup() {
  const [current, setCurrent] = useState(1)
  const finished = current === SETUP.length
  const complete = useCallback(() => {
    setCurrent((value) => value + 1)
    if (current === SETUP.length - 1) {
      toast.success("Setup complete", { description: "Your workspace is ready" })
    }
  }, [current])
  const restart = useCallback(() => setCurrent(0), [])
  return (
    <div className="flex w-full max-w-[360px] flex-col gap-5">
      <Timeline aria-label="Setup">
        {SETUP.map((title, index) => {
          const status = index < current ? "complete" : index === current ? "current" : "upcoming"
          return (
            <TimelineItem key={title} status={status}>
              <TimelineMarker tone={status === "complete" ? "valid" : "dot"}>
                {status === "complete" ? <CheckIcon aria-hidden="true" strokeWidth={3} /> : null}
              </TimelineMarker>
              <TimelineConnector />
              <TimelineTitle className={status === "upcoming" ? "text-fg-subtle" : ""}>{title}</TimelineTitle>
            </TimelineItem>
          )
        })}
      </Timeline>
      {finished ?
        (
          <Button variant="secondary" onClick={restart} className="self-start">
            <RotateCcwIcon aria-hidden="true" />
            Start over
          </Button>
        ) :
        (
          <Button onClick={complete} className="self-start">
            <CheckIcon aria-hidden="true" />
            Complete this step
          </Button>
        )}
    </div>
  )
}

const TONES = [
  { tone: "neutral", title: "Draft saved", Icon: ClockIcon },
  { tone: "accent", title: "Comment added", Icon: MessageCircleIcon },
  { tone: "valid", title: "Deploy succeeded", Icon: CheckIcon },
  { tone: "warning", title: "Sync paused", Icon: PauseIcon },
  { tone: "danger", title: "Payment failed: card declined", Icon: CircleAlertIcon }
] as const

const PROPS = [
  {
    name: "orientation",
    type: "\"vertical\" | \"horizontal\"",
    default: "\"vertical\"",
    description: "Timeline: which way events run."
  },
  { name: "feed", type: "boolean", description: "Timeline: announce as a feed of articles." },
  {
    name: "status",
    type: "\"complete\" | \"current\" | \"upcoming\"",
    description: "TimelineItem: styles marker and connector."
  },
  {
    name: "tone",
    type: "\"neutral\" | \"valid\" | \"accent\" | \"warning\" | \"danger\" | \"dot\"",
    default: "\"neutral\"",
    description: "TimelineMarker: colour."
  },
  { name: "dateTime", type: "string", description: "TimelineTime: machine-readable date." }
] as const

export default function TimelinePage() {
  return (
    <>
      <Section title="Activity">
        <Preview
          height="xl"
          code={`<Timeline aria-label="Activity">\n  <TimelineItem>\n    <TimelineMarker tone="accent"><MessageCircleIcon /></TimelineMarker>\n    <TimelineConnector />\n    <TimelineTitle>Lee Robinson commented</TimelineTitle>\n    <TimelineTime dateTime="…">2m</TimelineTime>\n  </TimelineItem>\n</Timeline>`}
        >
          <Activity />
        </Preview>
      </Section>

      <Section title="Status">
        <Preview
          code={`<TimelineItem status="current"><TimelineMarker tone="dot" /></TimelineItem>`}
        >
          <Setup />
        </Preview>
      </Section>

      <Section title="Tones">
        <Preview code={`<TimelineMarker tone="danger"><CircleAlertIcon /></TimelineMarker>`}>
          <Timeline aria-label="Tones" className="w-full max-w-[360px]">
            {TONES.map(({ tone, title, Icon }) => (
              <TimelineItem key={tone}>
                <TimelineMarker tone={tone}>
                  <Icon aria-hidden="true" strokeWidth={2.4} />
                </TimelineMarker>
                <TimelineConnector />
                <TimelineTitle>{title}</TimelineTitle>
              </TimelineItem>
            ))}
          </Timeline>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
