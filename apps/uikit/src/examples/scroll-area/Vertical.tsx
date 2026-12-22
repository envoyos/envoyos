/**
 * Scroll area example: a team list that scrolls inside a fixed height.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"
import { ScrollArea } from "@envoyos/ui/scroll-area"
import { Status } from "@envoyos/ui/status"

const TEAM = [
  { name: "Ana Silva", role: "Owner", presence: "online" },
  { name: "Tomás Reyes", role: "Engineer", presence: "online" },
  { name: "Mira Okafor", role: "Designer", presence: "away" },
  { name: "Jonah Pierce", role: "Product manager", presence: "online" },
  { name: "Leila Haddad", role: "Engineer", presence: "offline" },
  { name: "Kenji Watanabe", role: "Data analyst", presence: "online" },
  { name: "Priya Nair", role: "Design engineer", presence: "away" },
  { name: "Owen Brandt", role: "Support lead", presence: "online" },
  { name: "Sofia Lindqvist", role: "Engineer", presence: "offline" },
  { name: "Malik Johnson", role: "Marketing lead", presence: "online" }
] as const

/**
 * A team list that scrolls inside a fixed height.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Vertical() {
  return (
    <ScrollArea className="h-72 w-full max-w-[340px] rounded-lg bg-panel shadow-card">
      <ul className="flex flex-col py-1">
        {TEAM.map((person) => (
          <li key={person.name} className="flex h-12 items-center gap-2 px-3 text-[13px] hover:bg-hover">
            <Avatar name={person.name} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-medium">{person.name}</span>
              <span className="truncate text-xs text-fg-muted">{person.role}</span>
            </span>
            <Status kind={person.presence} pill>
              <span className="capitalize">{person.presence}</span>
            </Status>
          </li>
        ))}
      </ul>
    </ScrollArea>
  )
}
