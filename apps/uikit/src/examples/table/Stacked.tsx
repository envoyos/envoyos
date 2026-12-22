/**
 * Table example: a table that stacks its rows into labeled cards when it is narrow.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"
import { Status } from "@envoyos/ui/status"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableValue } from "@envoyos/ui/table"

const PRESENCE = { online: "Online", away: "Away", offline: "Offline" } as const

const MEMBERS = [
  { name: "Ana Silva", username: "ana", status: "online", projects: 6, tasks: 41, daysSinceActive: 0 },
  { name: "Tomás Reyes", username: "tomas", status: "online", projects: 4, tasks: 18, daysSinceActive: 0 },
  { name: "Mira Okafor", username: "mira", status: "away", projects: 3, tasks: 7, daysSinceActive: 2 },
  { name: "Leila Haddad", username: "leila", status: "offline", projects: 2, tasks: 1, daysSinceActive: 9 }
] as const

function MemberTable() {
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
        {MEMBERS.map((member) => (
          <TableRow key={member.username}>
            <TableCell>
              <span className="flex min-w-0 items-center gap-2.5">
                <Avatar name={member.name} size="sm" />
                <TableValue detail={`${member.username}@example.com`}>{member.name}</TableValue>
              </span>
            </TableCell>
            <TableCell label="Status">
              <Status kind={member.status} pill>
                {PRESENCE[member.status]}
              </Status>
            </TableCell>
            <TableCell numeric label="Projects">
              <TableValue detail={`${member.tasks} open ${member.tasks === 1 ? "task" : "tasks"}`}>
                {member.projects}
              </TableValue>
            </TableCell>
            <TableCell numeric label="Last active" className="text-fg-muted">
              {member.daysSinceActive === 0 ? "Today" : `${member.daysSinceActive}d ago`}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

/**
 * A table that stacks its rows into labeled cards when it is narrow.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Stacked() {
  return (
    <div className="flex w-full flex-col items-center gap-6">
      <div className="w-full">
        <MemberTable />
      </div>
      {/* The same table in a phone-sized column. */}
      <div className="w-full max-w-[360px]">
        <MemberTable />
      </div>
    </div>
  )
}
