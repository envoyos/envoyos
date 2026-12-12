import { useCallback, useState } from "react"

import { Avatar } from "@envoyos/tide-ui/avatar"
import { Badge } from "@envoyos/tide-ui/badge"
import { Tabs, TabsList, TabsPanel, TabsPanels, TabsTab } from "@envoyos/tide-ui/tabs"
import { ActivityIcon, FolderIcon, UserIcon } from "lucide-react"
import { TextMorph } from "torph/react"

import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { avatar, PROJECTS, TEAM } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Tabs",
  group: "Navigation",
  order: 1,
  lead: "Switch between views of the same content.",
  uses: ["@ui-sdk/react/tabs"]
}

const SHOWN_PROJECTS = PROJECTS.slice(0, 3).map((project) => ({
  ...project,
  ownerName: TEAM.find((member) => member.username === project.owner)?.name ?? project.owner
}))
const SECTIONS = ["Overview", "Projects", "Members", "Billing", "Integrations", "Security", "Audit log"] as const
const ACCOUNT = [
  ["Name", "Guillermo Rauch"],
  ["Email", "guillermo@example.com"],
  ["Plan", "Team"]
] as const
const ACTIVITY = [
  { username: "leerob", name: "Lee Robinson", action: "merged the website redesign", when: "12m" },
  { username: "shadcn", name: "shadcn", action: "published version 2.4", when: "1h" },
  { username: "rauchg", name: "Guillermo Rauch", action: "invited 2 members", when: "3h" },
  { username: "rauchg", name: "Guillermo Rauch", action: "moved billing to the Team plan", when: "Yesterday" }
] as const

const RANGES = {
  day: { visitors: "1,284", change: "+4.2%", label: "since yesterday" },
  week: { visitors: "9,410", change: "+12.8%", label: "since last week" },
  month: { visitors: "38,902", change: "+21.5%", label: "since last month" },
  all: { visitors: "412,390", change: "+318%", label: "since launch" }
} as const

type Range = keyof typeof RANGES

const isRange = (value: unknown): value is Range => typeof value === "string" && value in RANGES

const SECTION_NOTES: Record<string, string> = {
  overview: "Name, logo and the workspace URL.",
  projects: "Who can create projects, and the default template.",
  members: "13 members and 2 pending invites.",
  billing: "Team plan, renews on January 9.",
  integrations: "GitHub, Slack and Linear are connected.",
  security: "Passkeys required, sessions expire after 30 days.",
  "audit log": "Every change to settings, kept for a year."
}

function RangeStats() {
  const [range, setRange] = useState<Range>("week")
  const change = useCallback((value: unknown) => {
    if (isRange(value)) {
      setRange(value)
    }
  }, [])
  const stats = RANGES[range]
  return (
    <div className="flex flex-col items-center gap-4">
      <Tabs value={range} onValueChange={change}>
        <TabsList variant="pill" aria-label="Range">
          <TabsTab value="day">Day</TabsTab>
          <TabsTab value="week">Week</TabsTab>
          <TabsTab value="month">Month</TabsTab>
          <TabsTab value="year" disabled>
            Year
          </TabsTab>
          <TabsTab value="all">All time</TabsTab>
        </TabsList>
      </Tabs>
      <div className="flex flex-col items-center gap-1" aria-live="polite">
        <span className="text-[13px] text-fg-muted">Visitors</span>
        <span className="text-[32px] leading-none font-semibold tracking-[-0.02em] tabular">
          <TextMorph>{stats.visitors}</TextMorph>
        </span>
        <span className="text-[13px] text-fg-muted">
          <span className="font-medium text-valid-fg">{stats.change}</span> {stats.label}
        </span>
      </div>
    </div>
  )
}

const PROPS = [
  { name: "value / defaultValue", type: "string | null", description: "The selected tab." },
  {
    name: "onValueChange",
    type: "(value, details) => void",
    description: "Runs when the selection wants to change."
  },
  {
    name: "activation",
    type: "\"automatic\" | \"manual\"",
    default: "\"automatic\"",
    description: "Whether arrow keys select or only focus."
  },
  {
    name: "variant",
    type: "\"underline\" | \"pill\"",
    default: "\"underline\"",
    description: "On TabsList: a hairline with an ink bar, or a segmented track."
  },
  {
    name: "TabsPanels",
    type: "component",
    description: "Stacks panels in one cell so the outgoing one can fade over the incoming."
  },
  {
    name: "disabled",
    type: "boolean",
    description: "On TabsTab: focusable but can't be selected."
  }
] as const

export default function TabsPage() {
  return (
    <>
      <Section title="Underline">
        <Preview
          height="lg"
          stage="white"
          code={`<Tabs defaultValue="projects">
  <TabsList aria-label="Workspace">
    <TabsTab value="projects">Projects</TabsTab>
    <TabsTab value="account">Account</TabsTab>
    <TabsTab value="activity">Activity</TabsTab>
  </TabsList>
  <TabsPanels>
    <TabsPanel value="projects">…</TabsPanel>
    <TabsPanel value="account">…</TabsPanel>
    <TabsPanel value="activity">…</TabsPanel>
  </TabsPanels>
</Tabs>`}
        >
          <Tabs defaultValue="projects" className="w-full max-w-md self-start">
            <TabsList aria-label="Workspace">
              <TabsTab value="projects">Projects</TabsTab>
              <TabsTab value="account">Account</TabsTab>
              <TabsTab value="activity">Activity</TabsTab>
              <TabsTab value="settings" disabled>
                Settings
              </TabsTab>
            </TabsList>
            <TabsPanels>
              <TabsPanel value="projects">
                <ul className="overflow-hidden rounded-xl shadow-hairline">
                  {SHOWN_PROJECTS.map((project) => (
                    <li
                      key={project.id}
                      className="flex h-12 items-center gap-3 px-4 font-medium [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
                    >
                      <Avatar size="xs" name={project.ownerName} src={avatar(project.owner)} />
                      {project.name}
                      <span className="ms-auto text-[13px] font-normal text-fg-muted">{project.updated}</span>
                    </li>
                  ))}
                </ul>
              </TabsPanel>
              <TabsPanel value="account">
                <dl className="overflow-hidden rounded-xl shadow-hairline">
                  {ACCOUNT.map(([key, value]) => (
                    <div
                      key={key}
                      className="flex h-12 items-center justify-between px-4 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
                    >
                      <dt className="text-[13px] text-fg-muted">{key}</dt>
                      <dd className="m-0 font-medium">{value}</dd>
                    </div>
                  ))}
                </dl>
              </TabsPanel>
              <TabsPanel value="activity">
                <ul className="flex flex-col gap-3">
                  {ACTIVITY.map((entry) => (
                    <li key={entry.action} className="flex items-center gap-3 text-sm">
                      <Avatar size="xs" name={entry.name} src={avatar(entry.username)} />
                      <span className="min-w-0 flex-1 truncate text-fg-muted">
                        <span className="font-medium text-fg">{entry.name}</span> {entry.action}
                      </span>
                      <span className="shrink-0 text-[13px] text-fg-subtle">{entry.when}</span>
                    </li>
                  ))}
                </ul>
              </TabsPanel>
            </TabsPanels>
          </Tabs>
        </Preview>
      </Section>

      <Section title="Pill">
        <Preview
          code={`<Tabs value={range} onValueChange={setRange}>\n  <TabsList variant="pill" aria-label="Range">…</TabsList>\n</Tabs>`}
        >
          <RangeStats />
        </Preview>
      </Section>

      <Section title="Many tabs">
        <Preview code={`<TabsList aria-label="Settings">…</TabsList>`}>
          <Tabs defaultValue="overview" className="w-full max-w-[360px]">
            <TabsList aria-label="Settings">
              {SECTIONS.map((section) => (
                <TabsTab key={section} value={section.toLowerCase()}>
                  {section}
                </TabsTab>
              ))}
            </TabsList>
            <TabsPanels>
              {SECTIONS.map((section) => (
                <TabsPanel key={section} value={section.toLowerCase()} className="pt-3 text-sm text-fg-muted">
                  {SECTION_NOTES[section.toLowerCase()]}
                </TabsPanel>
              ))}
            </TabsPanels>
          </Tabs>
        </Preview>
      </Section>

      <Section title="With icons">
        <Preview code={`<TabsTab value="projects"><FolderIcon /> Projects <Badge size="sm">6</Badge></TabsTab>`}>
          <Tabs defaultValue="projects">
            <TabsList aria-label="Workspace">
              <TabsTab value="projects">
                <FolderIcon aria-hidden="true" />
                Projects
                <Badge size="sm">{PROJECTS.length}</Badge>
              </TabsTab>
              <TabsTab value="account">
                <UserIcon aria-hidden="true" />
                Account
              </TabsTab>
              <TabsTab value="activity">
                <ActivityIcon aria-hidden="true" />
                Activity
                <Badge size="sm" tone="accent">
                  {ACTIVITY.length}
                </Badge>
              </TabsTab>
            </TabsList>
          </Tabs>
          <Tabs defaultValue="projects">
            <TabsList variant="pill" aria-label="Workspace">
              <TabsTab value="projects">
                <FolderIcon aria-hidden="true" />
                Projects
              </TabsTab>
              <TabsTab value="account">
                <UserIcon aria-hidden="true" />
                Account
              </TabsTab>
              <TabsTab value="activity">
                <ActivityIcon aria-hidden="true" />
                Activity
              </TabsTab>
            </TabsList>
          </Tabs>
        </Preview>
      </Section>

      <Section title="Guidance">
        <Note tone="do">
          Keep tab labels to one or two words. They're names of places, not instructions.
        </Note>
        <Note tone="dont">
          Don't use tabs for steps in a flow. People expect to jump between tabs freely.
        </Note>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
