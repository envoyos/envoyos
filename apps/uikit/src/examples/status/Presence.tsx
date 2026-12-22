/**
 * Status example: team members with their presence, drawn as a dot.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"
import { Status, type StatusKind } from "@envoyos/ui/status"

const PRESENCE = {
  online: "Online",
  away: "Away",
  offline: "Offline"
} as const satisfies Partial<Record<StatusKind, string>>

const MEMBERS = [
  { name: "Ana Silva", role: "Owner", presence: "online" },
  { name: "Tomás Reyes", role: "Engineer", presence: "away" },
  { name: "Mira Okafor", role: "Designer", presence: "offline" }
] as const

/**
 * Team members with their presence, drawn as a dot.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Presence() {
  return (
    <ul className="flex w-full max-w-[360px] flex-col rounded-lg bg-bg p-1.5 shadow-card dark:bg-bg-2">
      {MEMBERS.map((member) => (
        <li key={member.name} className="flex h-12 items-center gap-3 px-2.5">
          <Avatar name={member.name} />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-medium">{member.name}</span>
            <span className="truncate text-sm text-fg-muted">{member.role}</span>
          </div>
          <Status kind={member.presence}>{PRESENCE[member.presence]}</Status>
        </li>
      ))}
    </ul>
  )
}
