/**
 * Command example: a palette of actions and people that opens from its trigger or its shortcut.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandFooter,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator
} from "@envoyos/ui/command"
import { CopyIcon, PlusIcon, SettingsIcon, UserPlusIcon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"
import { useState } from "react"

const TEAM = [
  { name: "Ana Silva", role: "Owner", email: "ana@example.com" },
  { name: "Tomás Reyes", role: "Engineer", email: "tomas@example.com" },
  { name: "Mira Okafor", role: "Designer", email: "mira@example.com" },
  { name: "Jonah Pierce", role: "Product manager", email: "jonah@example.com" }
] as const

const LINK = "https://app.example.com/p/website"

/**
 * A palette of actions and people that opens from its trigger or its shortcut.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Palette() {
  const [open, setOpen] = useState(false)

  const runCommand = (value: string) => {
    setOpen(false)

    const member = TEAM.find((person) => person.name === value)
    if (member) {
      toast(`Opened ${member.name}'s profile`, { description: member.email })

      return
    }

    if (value === "new") toast.success("Created Untitled project")
    if (value === "invite") toast("Opened the invite form")
    if (value === "settings") toast("Opened settings")
    if (value === "copy") {
      navigator.clipboard.writeText(LINK).then(
        () => toast.success("Link copied", { description: "app.example.com/p/website" }),
        () => toast.error("Couldn’t copy", { description: "Allow clipboard access and try again." })
      )
    }
  }

  return (
    <CommandDialog open={open} onOpenChange={setOpen} label="Search the workspace" trigger="Search people and actions">
      <Command onAction={runCommand} autoHighlight>
        <CommandInput aria-label="Search people and actions" placeholder="Type a name or an action…" />
        <CommandEmpty>No people or actions match.</CommandEmpty>
        <CommandList>
          <CommandGroup>
            <CommandGroupLabel>Actions</CommandGroupLabel>
            <CommandItem
              value="new"
              icon={<PlusIcon aria-hidden="true" />}
              shortcut="mod+n"
              keywords={["create", "start"]}
            >
              New project
            </CommandItem>
            <CommandItem
              value="invite"
              icon={<UserPlusIcon aria-hidden="true" />}
              keywords={["add", "member"]}
            >
              Invite a teammate
            </CommandItem>
            <CommandItem value="copy" icon={<CopyIcon aria-hidden="true" />} shortcut="mod+shift+c">
              Copy project link
            </CommandItem>
            <CommandItem value="settings" icon={<SettingsIcon aria-hidden="true" />} shortcut="mod+,">
              Open settings
            </CommandItem>
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup>
            <CommandGroupLabel>Team</CommandGroupLabel>
            {TEAM.map((member) => (
              <CommandItem key={member.email} value={member.name} label={member.name}>
                <Avatar name={member.name} size="sm" />
                {member.name}
                <span className="ms-auto text-[13px] font-normal text-fg-subtle">{member.role}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
        <CommandFooter />
      </Command>
    </CommandDialog>
  )
}
