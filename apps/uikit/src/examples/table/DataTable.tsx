/**
 * Table example: a sortable, selectable member table with a sticky header and row actions that ask before removing.
 * @stability unstable
 * @since 0.0.1
 */
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@envoyos/ui/alert-dialog"
import { Avatar } from "@envoyos/ui/avatar"
import { Checkbox } from "@envoyos/ui/checkbox"
import { CopyButton } from "@envoyos/ui/copy-button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@envoyos/ui/dropdown-menu"
import { EllipsisIcon, MailIcon, UserMinusIcon } from "@envoyos/ui/icons"
import { Status } from "@envoyos/ui/status"
import {
  type SortDirection,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableValue
} from "@envoyos/ui/table"
import { toast } from "@envoyos/ui/toast"
import { useState } from "react"

interface Member {
  readonly name: string
  readonly username: string
  readonly status: "online" | "away" | "offline"
  readonly projects: number
  readonly tasks: number
  readonly daysSinceActive: number
}

const MEMBERS: ReadonlyArray<Member> = [
  { name: "Ana Silva", username: "ana", status: "online", projects: 6, tasks: 41, daysSinceActive: 0 },
  { name: "Tomás Reyes", username: "tomas", status: "online", projects: 4, tasks: 18, daysSinceActive: 0 },
  { name: "Mira Okafor", username: "mira", status: "away", projects: 3, tasks: 7, daysSinceActive: 2 },
  { name: "Jonah Pierce", username: "jonah", status: "online", projects: 8, tasks: 63, daysSinceActive: 1 },
  { name: "Leila Haddad", username: "leila", status: "offline", projects: 2, tasks: 1, daysSinceActive: 9 },
  { name: "Kenji Watanabe", username: "kenji", status: "away", projects: 5, tasks: 22, daysSinceActive: 3 }
]

const PRESENCE = { online: "Online", away: "Away", offline: "Offline" } as const

type Key = "name" | "projects" | "daysSinceActive"

const COMPARE: Record<Key, (a: Member, b: Member) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  projects: (a, b) => a.projects - b.projects,
  daysSinceActive: (a, b) => a.daysSinceActive - b.daysSinceActive
}

function RowActions({ member, onRemove }: { readonly member: Member; readonly onRemove: (member: Member) => void }) {
  const [confirming, setConfirming] = useState(false)

  return (
    <div className="flex items-center justify-end gap-1">
      <CopyButton value={`${member.username}@example.com`} label={`Copy ${member.name}’s email`} iconOnly />
      <DropdownMenu>
        <DropdownMenuTrigger variant="ghost" size="icon" aria-label={`Actions for ${member.name}`}>
          <EllipsisIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            icon={<MailIcon aria-hidden="true" />}
            onSelect={() => toast(`Message to ${member.name} started`)}
          >
            Send a message
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            icon={<UserMinusIcon aria-hidden="true" />}
            destructive
            onSelect={() => setConfirming(true)}
          >
            Remove
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {/* The menu closes when an item is chosen, so the dialog lives beside it rather than inside. */}
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader icon={<UserMinusIcon aria-hidden="true" />}>
            <AlertDialogTitle>Remove {member.name} from the workspace?</AlertDialogTitle>
            <AlertDialogDescription>
              They lose access to its {member.projects} projects. You can invite them again later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction action={() => onRemove(member)}>Remove</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

/**
 * A sortable, selectable member table with a sticky header and row actions that ask before removing.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function DataTable() {
  const [sort, setSort] = useState<{ readonly key: Key; readonly direction: SortDirection }>({
    key: "projects",
    direction: "descending"
  })
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set(["tomas"]))
  const [members, setMembers] = useState(MEMBERS)

  const sign = sort.direction === "descending" ? -1 : 1
  const rows = members.toSorted((a, b) => COMPARE[sort.key](a, b) * sign)
  const allSelected = members.length > 0 && selected.size === members.length

  const directionOf = (key: Key): SortDirection => (sort.key === key ? sort.direction : "none")

  const toggleSort = (key: Key) => {
    setSort((current) => ({
      key,
      direction: current.key === key && current.direction === "descending" ? "ascending" : "descending"
    }))
  }

  const toggleRow = (username: string, checked: boolean) => {
    setSelected((current) => {
      const next = new Set(current)
      if (checked) next.add(username)
      else next.delete(username)

      return next
    })
  }

  const remove = (member: Member) => {
    setMembers((current) => current.filter((person) => person.username !== member.username))
    toggleRow(member.username, false)
    toast(`Removed ${member.name} from the workspace`)
  }

  return (
    <Table className="min-w-[680px]" containerClassName="max-h-[320px]">
      <TableCaption>{selected.size} of {members.length} selected, scroll the card to see the header stick</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead className="w-12 pr-0">
            <Checkbox
              aria-label="Select all members"
              checked={allSelected ? true : selected.size > 0 ? "indeterminate" : false}
              onCheckedChange={(next) =>
                setSelected(next === true ? new Set(members.map((member) => member.username)) : new Set())}
            />
          </TableHead>
          <TableHead sort={directionOf("name")} onSort={() => toggleSort("name")}>
            Member
          </TableHead>
          <TableHead>Status</TableHead>
          <TableHead numeric sort={directionOf("projects")} onSort={() => toggleSort("projects")}>
            Projects
          </TableHead>
          <TableHead numeric sort={directionOf("daysSinceActive")} onSort={() => toggleSort("daysSinceActive")}>
            Last active
          </TableHead>
          <TableHead className="w-24">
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
                <Checkbox
                  aria-label={`Select ${member.name}`}
                  checked={isSelected}
                  onCheckedChange={(next) => toggleRow(member.username, next === true)}
                />
              </TableCell>
              <TableCell>
                <span className="flex min-w-0 items-center gap-2.5">
                  <Avatar name={member.name} size="sm" />
                  <TableValue detail={`${member.username}@example.com`}>{member.name}</TableValue>
                </span>
              </TableCell>
              <TableCell>
                <Status kind={member.status} pill>
                  {PRESENCE[member.status]}
                </Status>
              </TableCell>
              <TableCell numeric>
                <TableValue detail={`${member.tasks} open ${member.tasks === 1 ? "task" : "tasks"}`}>
                  {member.projects}
                </TableValue>
              </TableCell>
              <TableCell numeric className="text-fg-muted">
                {member.daysSinceActive === 0 ? "Today" : `${member.daysSinceActive}d ago`}
              </TableCell>
              <TableCell className="w-24 pl-0">
                <RowActions member={member} onRemove={remove} />
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
