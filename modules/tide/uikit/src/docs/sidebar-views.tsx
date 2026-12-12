import { Avatar } from "@envoyos/tide-ui/avatar"
import { Badge } from "@envoyos/tide-ui/badge"
import { Switch } from "@envoyos/tide-ui/switch"

import { avatar, PROJECTS, TEAM } from "./samples/team.ts"

const STATS = [
  { label: "Open tasks", value: "24", change: "6 due this week" },
  { label: "Shipped", value: "9", change: "3 more than last week" },
  { label: "Online now", value: "6", change: "of 13 members" }
] as const

const MESSAGES = [
  { username: "leerob", subject: "Can you review the pricing page?", when: "9:41", unread: true },
  { username: "shadcn", subject: "New button variants are ready", when: "8:15", unread: true },
  { username: "rauchg", subject: "Launch moved to Thursday", when: "Yesterday", unread: false },
  { username: "gaearon", subject: "Notes from the planning call", when: "Mon", unread: false }
] as const

const SETTINGS = [
  { label: "Email me a weekly summary", on: true },
  { label: "Notify me when I'm mentioned", on: true },
  { label: "Show completed tasks", on: false }
] as const

const STATUS_TONE = { active: "live", paused: "paused", archived: "neutral" } as const

const nameOf = (username: string) => TEAM.find((member) => member.username === username)?.name ?? username

const row = "flex items-center gap-3 px-4 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"

/** What the sidebar demo's page shows for each item, so picking one visibly changes the page. */
export function SidebarView({ active }: { readonly active: string }) {
  const project = PROJECTS.find((item) => item.id === active)
  const member = TEAM.find((item) => item.username === active)

  if (active === "dashboard") {
    return (
      <div className="grid gap-3 sm:grid-cols-3">
        {STATS.map((stat) => (
          <div key={stat.label} className="flex flex-col gap-1 rounded-lg bg-bg-2 p-4 shadow-hairline">
            <span className="text-[13px] text-fg-muted">{stat.label}</span>
            <span className="text-2xl font-semibold tracking-[-0.02em] tabular">{stat.value}</span>
            <span className="text-[12px] text-fg-subtle">{stat.change}</span>
          </div>
        ))}
      </div>
    )
  }

  if (active === "inbox") {
    return (
      <ul className="overflow-hidden rounded-lg bg-bg-2 shadow-hairline">
        {MESSAGES.map((message) => (
          <li key={message.subject} className={`${row} h-14`}>
            <Avatar size="sm" name={nameOf(message.username)} src={avatar(message.username)} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-medium">{nameOf(message.username)}</span>
              <span className="truncate text-[13px] text-fg-muted">{message.subject}</span>
            </span>
            <span className="flex shrink-0 items-center gap-2 text-[12px] text-fg-subtle">
              {message.when}
              {message.unread ? <span aria-label="Unread" className="size-2 rounded-full bg-accent" /> : null}
            </span>
          </li>
        ))}
      </ul>
    )
  }

  if (project) {
    return (
      <div className="flex flex-col gap-4 rounded-lg bg-bg-2 p-5 shadow-hairline">
        <div className="flex items-center gap-2">
          <span className="text-lg font-semibold">{project.name}</span>
          <Badge size="sm" tone={STATUS_TONE[project.status]} className="capitalize">
            {project.status}
          </Badge>
        </div>
        <p className="text-sm text-fg-muted">{project.description}</p>
        <div className="flex items-center gap-3 text-[13px] text-fg-muted">
          <Avatar size="xs" name={nameOf(project.owner)} src={avatar(project.owner)} />
          Led by {nameOf(project.owner)}, {project.members} members, updated {project.updated}
        </div>
      </div>
    )
  }

  if (active === "team") {
    return (
      <ul className="grid gap-2 sm:grid-cols-2">
        {TEAM.slice(0, 6).map((person) => (
          <li key={person.username} className="flex items-center gap-3 rounded-lg bg-bg-2 p-3 shadow-hairline">
            <Avatar size="sm" name={person.name} src={avatar(person.username)} />
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-medium">{person.name}</span>
              <span className="truncate text-[12px] text-fg-muted">{person.role}</span>
            </span>
          </li>
        ))}
      </ul>
    )
  }

  if (active === "settings") {
    return (
      <ul className="overflow-hidden rounded-lg bg-bg-2 shadow-hairline">
        {SETTINGS.map((setting) => (
          <li key={setting.label} className={`${row} h-14 justify-between text-sm font-medium`}>
            {setting.label}
            <Switch defaultChecked={setting.on} aria-label={setting.label} />
          </li>
        ))}
      </ul>
    )
  }

  if (member) {
    return (
      <div className="flex items-center gap-4 rounded-lg bg-bg-2 p-5 shadow-hairline">
        <Avatar size="lg" name={member.name} src={avatar(member.username)} />
        <span className="flex min-w-0 flex-col">
          <span className="text-lg font-semibold">{member.name}</span>
          <span className="text-sm text-fg-muted">{member.role}, {member.email}</span>
        </span>
      </div>
    )
  }

  return null
}
