/**
 * Command example: an inline command list that assigns a task to a teammate.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Avatar } from "@envoyos/ui/avatar"
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@envoyos/ui/command"
import { toast } from "@envoyos/ui/toast"

const TEAM = [
  { name: "Ana Silva", email: "ana@example.com" },
  { name: "Tomás Reyes", email: "tomas@example.com" },
  { name: "Mira Okafor", email: "mira@example.com" },
  { name: "Jonah Pierce", email: "jonah@example.com" },
  { name: "Leila Haddad", email: "leila@example.com" },
  { name: "Kenji Watanabe", email: "kenji@example.com" }
] as const

/**
 * An inline command list that assigns a task to a teammate.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Inline() {
  const [assignee, setAssignee] = useState<string>("Mira Okafor")

  const assign = (name: string) => {
    setAssignee(name)
    toast.success(`Assigned to ${name}`)
  }

  return (
    <div className="flex w-full max-w-[420px] flex-col gap-3">
      <p className="flex h-6 items-center gap-2 text-sm text-fg-muted" aria-live="polite">
        <Avatar name={assignee} size="xs" />
        Assigned to <span className="font-medium text-fg">{assignee}</span>
      </p>
      <div className="popup-surface overflow-hidden rounded-xl bg-popover shadow-menu">
        <Command onAction={assign}>
          <CommandInput aria-label="Search people" placeholder="Search people" />
          <CommandEmpty>Nobody by that name.</CommandEmpty>
          <CommandList>
            {TEAM.map((person) => (
              <CommandItem key={person.email} value={person.name} label={person.name} keywords={[person.email]}>
                <Avatar name={person.name} size="sm" />
                {person.name}
                <span className="ms-auto text-[13px] font-normal text-fg-subtle">{person.email}</span>
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </div>
    </div>
  )
}
