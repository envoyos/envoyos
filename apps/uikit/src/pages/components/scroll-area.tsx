import { useCallback, useState } from "react"

import { Avatar } from "@envoyos/ui/avatar"
import { Badge } from "@envoyos/ui/badge"
import { ScrollArea } from "@envoyos/ui/scroll-area"
import { Toggle } from "@envoyos/ui/toggle"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { avatar, type Member, TEAM } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Scroll area",
  group: "Layout",
  order: 2,
  lead: "Custom scrollbars that fade when idle.",
  uses: ["@ui-sdk/react/scroll-area"]
}

const CHIPS = [
  "Design",
  "Engineering",
  "Marketing",
  "Product",
  "Support",
  "Finance",
  "Open source",
  "Research",
  "Legal",
  "People"
]

const PRESENCE: Record<Member["status"], { readonly label: string; readonly tone: "live" | "paused" | "neutral" }> = {
  online: { label: "Online", tone: "live" },
  away: { label: "Away", tone: "paused" },
  offline: { label: "Offline", tone: "neutral" }
}

function TeamChip({
  team,
  pressed,
  onToggle
}: {
  readonly team: string
  readonly pressed: boolean
  readonly onToggle: (team: string, pressed: boolean) => void
}) {
  const change = useCallback((next: boolean) => onToggle(team, next), [onToggle, team])
  return (
    <Toggle variant="outline" pressed={pressed} onPressedChange={change} className="rounded-md">
      {team}
    </Toggle>
  )
}

function Teams() {
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set(["Design", "Engineering"]))
  const toggle = useCallback(
    (team: string, pressed: boolean) =>
      setChosen((current) => {
        const next = new Set(current)
        if (pressed) {
          next.add(team)
        } else {
          next.delete(team)
        }
        return next
      }),
    []
  )
  return (
    <div className="flex w-full max-w-[420px] flex-col gap-3">
      <span className="text-sm text-fg-muted tabular">
        {chosen.size === 0 ? "Every team" : `${chosen.size} of ${CHIPS.length} teams`}
      </span>
      <ScrollArea orientation="horizontal">
        <div className="flex w-max gap-2 pb-3">
          {CHIPS.map((chip) => <TeamChip key={chip} team={chip} pressed={chosen.has(chip)} onToggle={toggle} />)}
        </div>
      </ScrollArea>
    </div>
  )
}

const PROPS = [
  {
    name: "orientation",
    type: "\"vertical\" | \"horizontal\" | \"both\"",
    default: "\"vertical\"",
    description: "Which scrollbars to draw."
  },
  {
    name: "type",
    type: "\"auto\" | \"always\" | \"scroll\" | \"hover\"",
    default: "\"hover\"",
    description: "When scrollbars show."
  },
  {
    name: "fade",
    type: "boolean",
    default: "true",
    description: "Mask the edges content hides behind."
  },
  {
    name: "scrollHideDelay",
    type: "number",
    description: "How long bars linger after scrolling, in ms."
  },
  { name: "viewportClassName", type: "string", description: "Classes for the scrolling element." }
] as const

export default function ScrollAreaPage() {
  return (
    <>
      <Section title="Vertical">
        <Preview height="lg" code={`<ScrollArea className="h-72">…</ScrollArea>`}>
          <ScrollArea className="h-72 w-full max-w-[340px] rounded-lg bg-panel shadow-card">
            <ul className="flex flex-col py-1">
              {TEAM.map((person) => (
                <li key={person.username} className="flex h-12 items-center gap-2 px-3 text-[13px] hover:bg-hover">
                  <Avatar name={person.name} src={avatar(person.username)} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium">{person.name}</span>
                    <span className="truncate text-xs text-fg-muted">{person.role}</span>
                  </span>
                  <Badge tone={PRESENCE[person.status].tone} dot>
                    {PRESENCE[person.status].label}
                  </Badge>
                </li>
              ))}
            </ul>
          </ScrollArea>
        </Preview>
      </Section>

      <Section title="Horizontal">
        <Preview
          code={`<ScrollArea orientation="horizontal">\n  <Toggle variant="outline" pressed={chosen.has(team)} onPressedChange={toggle}>{team}</Toggle>\n</ScrollArea>`}
        >
          <Teams />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
