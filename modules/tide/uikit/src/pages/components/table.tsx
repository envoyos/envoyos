import { useCallback, useMemo, useState } from "react"

import { Avatar } from "@envoyos/tide-ui/avatar"
import { Badge } from "@envoyos/tide-ui/badge"
import { Checkbox } from "@envoyos/tide-ui/checkbox"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@envoyos/tide-ui/dropdown-menu"
import {
  GroupedList,
  GroupedListRow,
  type SortDirection,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableValue
} from "@envoyos/tide-ui/table"
import { toast } from "@envoyos/tide-ui/toast"
import {
  BellIcon,
  CopyIcon,
  EllipsisIcon,
  GlobeIcon,
  LanguagesIcon,
  MailIcon,
  ShieldCheckIcon,
  UserMinusIcon
} from "lucide-react"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { avatar, type Member, TEAM } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Table",
  group: "Display",
  order: 8,
  lead: "Grouped lists and data tables."
}

interface Row extends Member {
  readonly projects: number
  readonly tasks: number
  readonly lastActiveDays: number
}

const WORKLOAD = [
  { projects: 6, tasks: 41, lastActiveDays: 0 },
  { projects: 4, tasks: 18, lastActiveDays: 0 },
  { projects: 3, tasks: 7, lastActiveDays: 2 },
  { projects: 8, tasks: 63, lastActiveDays: 1 },
  { projects: 2, tasks: 1, lastActiveDays: 9 },
  { projects: 5, tasks: 22, lastActiveDays: 3 }
] as const

const MEMBER_ROWS: ReadonlyArray<Row> = WORKLOAD.map((workload, index) => ({
  ...(TEAM[index] as Member),
  ...workload
}))

const LIST_ROWS = MEMBER_ROWS.slice(0, 3).map((member) => ({
  username: member.username,
  name: member.name,
  role: member.role,
  media: <Avatar name={member.name} src={avatar(member.username)} size="sm" />,
  presence: <PresenceBadge member={member} />
}))

type Key = "name" | "projects" | "active"

const COMPARE: Record<Key, (a: Row, b: Row) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  projects: (a, b) => a.projects - b.projects,
  active: (a, b) => a.lastActiveDays - b.lastActiveDays
}

const PRESENCE: Record<Member["status"], { readonly label: string; readonly tone: "live" | "paused" | "neutral" }> = {
  online: { label: "Online", tone: "live" },
  away: { label: "Away", tone: "paused" },
  offline: { label: "Offline", tone: "neutral" }
}

const tasksDetail = (member: Row) => `${member.tasks} open ${member.tasks === 1 ? "task" : "tasks"}`

const activeLabel = (days: number) => (days === 0 ? "Today" : `${days}d ago`)

function MemberCell({ member }: { readonly member: Row }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Avatar name={member.name} src={avatar(member.username)} size="sm" />
      <TableValue detail={member.email}>{member.name}</TableValue>
    </span>
  )
}

function PresenceBadge({ member }: { readonly member: Row }) {
  const presence = PRESENCE[member.status]
  return (
    <Badge tone={presence.tone} size="sm">
      {presence.label}
    </Badge>
  )
}

function SelectBox({
  member,
  checked,
  onToggle
}: {
  readonly member: Row
  readonly checked: boolean
  readonly onToggle: (username: string, checked: boolean) => void
}) {
  const change = useCallback((next: boolean | string) => onToggle(member.username, next === true), [
    onToggle,
    member.username
  ])
  return <Checkbox aria-label={`Select ${member.name}`} checked={checked} onCheckedChange={change} />
}

const COPY_ICON = <CopyIcon aria-hidden="true" />
const MAIL_ICON = <MailIcon aria-hidden="true" />
const REMOVE_ICON = <UserMinusIcon aria-hidden="true" />

function RowActions({
  member,
  onRemove
}: {
  readonly member: Row
  readonly onRemove: (username: string) => void
}) {
  const copy = useCallback(() => {
    void navigator.clipboard.writeText(member.email)
    toast.success("Email copied", { description: member.email })
  }, [member.email])
  const message = useCallback(() => toast(`Message to ${member.name} started`), [member.name])
  const remove = useCallback(() => {
    onRemove(member.username)
    toast(`Removed ${member.name} from the workspace`)
  }, [member.name, member.username, onRemove])
  return (
    <DropdownMenu>
      <DropdownMenuTrigger variant="ghost" size="icon" aria-label={`Actions for ${member.name}`}>
        <EllipsisIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem icon={MAIL_ICON} onSelect={message}>
          Send a message
        </DropdownMenuItem>
        <DropdownMenuItem icon={COPY_ICON} onSelect={copy}>
          Copy email
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem icon={REMOVE_ICON} destructive onSelect={remove}>
          Remove
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function DataTable() {
  const [sort, setSort] = useState<{ key: Key; dir: SortDirection }>({
    key: "projects",
    dir: "descending"
  })
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set(["leerob"]))
  const [members, setMembers] = useState<ReadonlyArray<Row>>(MEMBER_ROWS)
  const rows = useMemo(() => {
    const sign = sort.dir === "descending" ? -1 : 1
    return members.toSorted((a, b) => COMPARE[sort.key](a, b) * sign)
  }, [members, sort])
  const remove = useCallback((username: string) => {
    setMembers((current) => current.filter((member) => member.username !== username))
    setSelected((current) => {
      const next = new Set(current)
      next.delete(username)
      return next
    })
  }, [])
  const allSelected = members.length > 0 && selected.size === members.length
  const toggleAll = useCallback(
    (next: boolean | string) =>
      setSelected(next === true ? new Set(members.map((member) => member.username)) : new Set()),
    [members]
  )
  const toggleSort = useCallback(
    (key: Key) =>
      setSort((current) => ({
        key,
        dir: current.key === key && current.dir === "descending" ? "ascending" : "descending"
      })),
    []
  )
  const byName = useCallback(() => toggleSort("name"), [toggleSort])
  const byProjects = useCallback(() => toggleSort("projects"), [toggleSort])
  const byActive = useCallback(() => toggleSort("active"), [toggleSort])
  const toggleRow = useCallback(
    (username: string, checked: boolean) =>
      setSelected((current) => {
        const next = new Set(current)
        if (checked) {
          next.add(username)
        } else {
          next.delete(username)
        }
        return next
      }),
    []
  )
  const direction = (key: Key): SortDirection => (sort.key === key ? sort.dir : "none")
  return (
    <Table className="min-w-[640px]" containerClassName="max-h-[320px]">
      <TableCaption>{selected.size} of {members.length} selected, scroll the card to see the header stick</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead className="w-12 pr-0">
            <Checkbox
              aria-label="Select all members"
              checked={allSelected ? true : selected.size > 0 ? "indeterminate" : false}
              onCheckedChange={toggleAll}
            />
          </TableHead>
          <TableHead sort={direction("name")} onSort={byName}>
            Member
          </TableHead>
          <TableHead>Status</TableHead>
          <TableHead numeric sort={direction("projects")} onSort={byProjects}>
            Projects
          </TableHead>
          <TableHead numeric sort={direction("active")} onSort={byActive}>
            Last active
          </TableHead>
          <TableHead className="w-14">
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((member) => {
          const isSelected = selected.has(member.username)
          return (
            <TableRow key={member.username} data-selected={isSelected ? "" : undefined}>
              <TableCell className="w-12 pr-0">
                <SelectBox member={member} checked={isSelected} onToggle={toggleRow} />
              </TableCell>
              <TableCell>
                <MemberCell member={member} />
              </TableCell>
              <TableCell>
                <PresenceBadge member={member} />
              </TableCell>
              <TableCell numeric>
                <TableValue detail={tasksDetail(member)}>{member.projects}</TableValue>
              </TableCell>
              <TableCell numeric className="text-fg-muted">
                {activeLabel(member.lastActiveDays)}
              </TableCell>
              <TableCell className="w-14 pl-0">
                <RowActions member={member} onRemove={remove} />
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}

function StackedTable() {
  return (
    <Table layout="stack">
      <TableHeader>
        <TableRow>
          <TableHead>Member</TableHead>
          <TableHead>Status</TableHead>
          <TableHead numeric>Projects</TableHead>
          <TableHead numeric>Last active</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {MEMBER_ROWS.slice(0, 4).map((member) => (
          <TableRow key={member.username}>
            <TableCell>
              <MemberCell member={member} />
            </TableCell>
            <TableCell label="Status">
              <PresenceBadge member={member} />
            </TableCell>
            <TableCell numeric label="Projects">
              <TableValue detail={tasksDetail(member)}>{member.projects}</TableValue>
            </TableCell>
            <TableCell numeric label="Last active" className="text-fg-muted">
              {activeLabel(member.lastActiveDays)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

const LANGUAGES = ["English", "Deutsch", "Français", "日本語"] as const
const ZONES = ["UTC+1", "UTC", "UTC−5", "UTC+5:30"] as const

function nextOf<T>(list: ReadonlyArray<T>, value: T): T {
  return list[(list.indexOf(value) + 1) % list.length] ?? value
}

function Preferences() {
  const [notifications, setNotifications] = useState(true)
  const [language, setLanguage] = useState<(typeof LANGUAGES)[number]>("English")
  const [zone, setZone] = useState<(typeof ZONES)[number]>("UTC+1")
  const toggleNotifications = useCallback(() => setNotifications((value) => !value), [])
  const nextLanguage = useCallback(() => setLanguage((value) => nextOf(LANGUAGES, value)), [])
  const nextZone = useCallback(() => setZone((value) => nextOf(ZONES, value)), [])
  return (
    <GroupedList title="Preferences">
      <GroupedListRow
        media={BELL_ICON}
        title="Notifications"
        value={notifications ? "On" : "Off"}
        onPress={toggleNotifications}
      />
      <GroupedListRow media={LANGUAGES_ICON} title="Language" value={language} onPress={nextLanguage} />
      <GroupedListRow media={GLOBE_ICON} title="Time zone" value={zone} onPress={nextZone} />
      <GroupedListRow
        media={SHIELDCHECK_ICON}
        title="Workspace with a very long name that has to truncate"
        value="northwind-internal-tools-staging"
      />
    </GroupedList>
  )
}

const BELL_ICON = <BellIcon aria-hidden="true" className="size-5 text-icon" />
const LANGUAGES_ICON = <LanguagesIcon aria-hidden="true" className="size-5 text-icon" />
const GLOBE_ICON = <GlobeIcon aria-hidden="true" className="size-5 text-icon" />
const SHIELDCHECK_ICON = <ShieldCheckIcon aria-hidden="true" className="size-5 text-icon" />

const PROPS = [
  { name: "title", type: "ReactNode", description: "GroupedList: heading above the card." },
  {
    name: "title / media / value / trailing",
    type: "ReactNode",
    description: "GroupedListRow: the row's slots."
  },
  {
    name: "onPress",
    type: "() => void",
    description: "GroupedListRow: makes the row a button with a chevron."
  },
  {
    name: "layout",
    type: "\"scroll\" | \"stack\"",
    default: "\"scroll\"",
    description: "Table: scroll sideways or stack rows when narrow."
  },
  {
    name: "containerClassName",
    type: "string",
    description: "Table: classes for the scrolling card."
  },
  {
    name: "sort",
    type: "\"ascending\" | \"descending\" | \"none\"",
    description: "TableHead: sets aria-sort and the arrow."
  },
  { name: "onSort", type: "() => void", description: "TableHead: makes the header a sort button." },
  {
    name: "numeric",
    type: "boolean",
    default: "false",
    description: "TableHead, TableCell: right-align, with tabular figures."
  },
  {
    name: "label",
    type: "string",
    description: "TableCell: the column name shown beside the value when the table stacks."
  },
  {
    name: "data-selected",
    type: "attribute",
    description: "TableRow: marks the row selected (aria-selected works too)."
  },
  {
    name: "detail",
    type: "ReactNode",
    description: "TableValue: the muted second line under a value."
  }
] as const

export default function TablePage() {
  return (
    <>
      <Section title="Grouped list">
        <Preview
          height="xl"
          code={`<GroupedList title="Preferences">\n  <GroupedListRow media={<BellIcon />} title="Notifications" value={notifications ? "On" : "Off"} onPress={toggle} />\n</GroupedList>`}
        >
          <div className="flex w-full max-w-[440px] flex-col gap-8">
            <Preferences />
            <GroupedList title="Team">
              {LIST_ROWS.map((row) => (
                <GroupedListRow
                  key={row.username}
                  media={row.media}
                  title={row.name}
                  value={row.role}
                  trailing={row.presence}
                />
              ))}
            </GroupedList>
          </div>
        </Preview>
      </Section>

      <Section title="Data table">
        <Preview
          stage="white"
          height="xl"
          code={`<Table containerClassName="max-h-80">\n  <TableHeader>\n    <TableRow>\n      <TableHead numeric sort={dir} onSort={toggle}>Projects</TableHead>\n    </TableRow>\n  </TableHeader>\n  <TableBody>\n    <TableRow data-selected>\n      <TableCell numeric>\n        <TableValue detail="18 open tasks">4</TableValue>\n      </TableCell>\n      <TableCell><DropdownMenu>…</DropdownMenu></TableCell>\n    </TableRow>\n  </TableBody>\n</Table>`}
        >
          <DataTable />
        </Preview>
      </Section>

      <Section title="Stacked on phones">
        <Preview
          height="xl"
          code={`<Table layout="stack">\n  …\n  <TableCell><MemberCell /></TableCell>\n  <TableCell numeric label="Projects">4</TableCell>\n</Table>`}
        >
          <div className="flex w-full flex-col items-center gap-6">
            <div className="w-full">
              <StackedTable />
            </div>
            <div className="w-full max-w-[360px]">
              <StackedTable />
            </div>
          </div>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
