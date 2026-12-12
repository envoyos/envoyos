import { Avatar } from "@envoyos/tide-ui/avatar"
import { Badge } from "@envoyos/tide-ui/badge"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@envoyos/tide-ui/hover-card"
import { CalendarIcon, FolderIcon } from "lucide-react"

import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { avatar, TEAM } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Hover card",
  group: "Overlays",
  order: 6,
  lead: "A preview that opens when someone pauses on a link.",
  uses: ["@ui-sdk/react/hover-card"]
}

const CONTRIBUTORS = TEAM.slice(0, 5)

const STATS = [
  ["Projects", "3"],
  ["Open tasks", "12"],
  ["Last active", "2 hours ago"]
] as const

function MemberPreview() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Avatar name="shadcn" src={avatar("shadcn")} size="lg" />
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-semibold tracking-[-0.01em]">
            shadcn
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
  )
}

function ProjectPreview() {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <FolderIcon aria-hidden="true" className="size-4 text-icon" />
        <span className="font-semibold">Design system</span>
        <Badge size="sm" tone="live" className="ms-auto">
          Active
        </Badge>
      </div>
      <p className="text-sm text-fg-muted">Tokens and components shared by every product.</p>
      <div className="flex items-center justify-between">
        <span className="flex -space-x-1.5">
          {CONTRIBUTORS.map((member) => (
            <Avatar
              key={member.username}
              size="xs"
              name={member.name}
              src={avatar(member.username)}
              className="ring-2 ring-popover"
            />
          ))}
        </span>
        <span className="text-[13px] text-fg-subtle">8 members, updated 3d ago</span>
      </div>
    </div>
  )
}

const PROPS = [
  {
    name: "delay",
    type: "number",
    default: "500",
    description: "Milliseconds before it opens on hover or focus."
  },
  {
    name: "closeDelay",
    type: "number",
    default: "150",
    description: "Delay before it closes."
  },
  {
    name: "href",
    type: "string",
    description: "On HoverCardTrigger: renders a link."
  },
  {
    name: "side / sideOffset",
    type: "Side / number",
    default: "\"bottom\" / 10",
    description: "On HoverCardContent."
  },
  { name: "arrow", type: "boolean", default: "false", description: "On HoverCardContent." }
] as const

export default function HoverCardPage() {
  return (
    <>
      <Section title="Member preview">
        <Preview
          code={`<HoverCard>
  <HoverCardTrigger href="https://github.com/shadcn">@shadcn</HoverCardTrigger>
  <HoverCardContent>…</HoverCardContent>
</HoverCard>`}
        >
          <div className="max-w-[420px] text-center text-[17px] leading-[26px] text-fg-muted">
            Assigned to{" "}
            <HoverCard>
              <HoverCardTrigger href="#shadcn">@shadcn</HoverCardTrigger>
              <HoverCardContent>
                <MemberPreview />
              </HoverCardContent>
            </HoverCard>{" "}
            for review, due on Friday afternoon.
          </div>
        </Preview>
        <Note>
          Everything in the card must also be on the page the link opens.
        </Note>
      </Section>

      <Section title="With an arrow">
        <Preview code={`<HoverCardContent side="top" arrow>…</HoverCardContent>`}>
          <div className="max-w-[420px] text-center text-[17px] leading-[26px] text-fg-muted">
            Tokens moved to the{" "}
            <HoverCard>
              <HoverCardTrigger href="#design-system">Design system</HoverCardTrigger>
              <HoverCardContent side="top" arrow className="w-[300px]">
                <ProjectPreview />
              </HoverCardContent>
            </HoverCard>{" "}
            project, reviewed by{" "}
            <HoverCard>
              <HoverCardTrigger href="#mikearnaldi">@mikearnaldi</HoverCardTrigger>
              <HoverCardContent side="top" arrow className="w-[260px]">
                <div className="flex items-center gap-3">
                  <Avatar name="Michael Arnaldi" src={avatar("mikearnaldi")} />
                  <div className="min-w-0">
                    <p className="font-semibold">Michael Arnaldi</p>
                    <p className="text-sm text-fg-muted">Engineer, 9 tasks closed this week</p>
                  </div>
                </div>
              </HoverCardContent>
            </HoverCard>.
          </div>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
