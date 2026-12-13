import { useCallback, useState } from "react"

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
import { toast } from "@envoyos/ui/toast"

import { Avatar } from "@envoyos/ui/avatar"

import { copyText } from "../../docs/clipboard.ts"
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { ICONS } from "../../docs/overlays-icons.tsx"
import { avatar, type Member, TEAM } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Command",
  group: "Menus",
  order: 4,
  lead: "A searchable palette of commands.",
  uses: ["@ui-sdk/react/command", "@ui-sdk/react/dialog", "motion"]
}

const PALETTE_RESULTS: Record<string, string> = {
  "New project": "Created Untitled project",
  "Invite a teammate": "Opened the invite form",
  "Open settings": "Opened settings"
}

const KEYWORDS_PROJECT = ["new", "create", "start"]
const KEYWORDS_INVITE = ["add", "member", "teammate"]

function Palette() {
  const [open, setOpen] = useState(false)
  const run = useCallback(async (value: string) => {
    setOpen(false)
    const member = TEAM.find((person) => person.name === value)
    if (member) {
      toast(`Opened ${member.name}'s profile`, { description: member.email })
      return
    }
    if (value === "Copy project link") {
      await copyText(
        "https://app.example.com/p/website",
        () => toast.success("Link copied", { description: "app.example.com/p/website" })
      )
      return
    }
    toast(PALETTE_RESULTS[value] ?? value)
  }, [])
  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      label="Search the workspace"
      trigger="Search people and actions"
    >
      <Command onAction={run} autoHighlight>
        <CommandInput
          aria-label="Search people and actions"
          placeholder="Type a name or an action…"
        />
        <CommandEmpty>No people or actions match.</CommandEmpty>
        <CommandList>
          <CommandGroup>
            <CommandGroupLabel>Actions</CommandGroupLabel>
            <CommandItem
              value="New project"
              icon={ICONS.plus}
              shortcut="mod+n"
              keywords={KEYWORDS_PROJECT}
            >
              New project
            </CommandItem>
            <CommandItem value="Invite a teammate" icon={ICONS.invite} keywords={KEYWORDS_INVITE}>
              Invite a teammate
            </CommandItem>
            <CommandItem value="Copy project link" icon={ICONS.copy} shortcut="mod+shift+c">
              Copy project link
            </CommandItem>
            <CommandItem value="Open settings" icon={ICONS.settings} shortcut="mod+,">
              Open settings
            </CommandItem>
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup>
            <CommandGroupLabel>Team</CommandGroupLabel>
            {TEAM.slice(0, 5).map((member) => (
              <CommandItem key={member.username} value={member.name}>
                <Avatar name={member.name} src={avatar(member.username)} size="sm" />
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

function AssigneePicker() {
  const [assignee, setAssignee] = useState<Member | undefined>(TEAM[2])
  const choose = useCallback((value: string) => {
    const member = TEAM.find((person) => person.name === value)
    setAssignee(member)
    if (member) {
      toast.success(`Assigned to ${member.name}`)
    }
  }, [])
  return (
    <div className="flex w-full max-w-[420px] flex-col gap-3">
      <p className="flex h-6 items-center gap-2 text-sm text-fg-muted" aria-live="polite">
        {assignee ?
          (
            <>
              <Avatar name={assignee.name} src={avatar(assignee.username)} size="xs" />
              Assigned to <span className="font-medium text-fg">{assignee.name}</span>
            </>
          ) :
          "Nobody assigned"}
      </p>
      <div className="popup-surface overflow-hidden rounded-xl bg-popover shadow-menu">
        <Command onAction={choose}>
          <CommandInput aria-label="Search people" placeholder="Search people" />
          <CommandEmpty>Nobody by that name.</CommandEmpty>
          <CommandList>
            {TEAM.map((person) => (
              <CommandItem key={person.username} value={person.name}>
                <Avatar name={person.name} src={avatar(person.username)} size="sm" />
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

const PROPS = [
  {
    name: "onAction",
    type: "(value, details) => unknown",
    description: "On Command: runs the chosen command."
  },
  {
    name: "filter",
    type: "\"fuzzy\" | \"contains\" | \"startsWith\" | fn",
    default: "\"fuzzy\"",
    description: "On Command: how typing narrows the list."
  },
  {
    name: "autoHighlight",
    type: "boolean",
    description: "On Command: highlight the best match so Enter runs it."
  },
  {
    name: "keywords",
    type: "string[]",
    description: "On CommandItem: extra words the search matches."
  },
  {
    name: "shortcut (item)",
    type: "string",
    description: "On CommandItem: runs it, and shows the keys."
  },
  { name: "icon", type: "ReactNode", description: "On CommandItem: shown in a 28px tile." },
  {
    name: "shortcut (dialog)",
    type: "string",
    default: "\"mod+k\"",
    description: "On CommandDialog: opens the palette from anywhere."
  }
] as const

export default function CommandPage() {
  return (
    <>
      <Section title="Palette" lead="Press ⌘K or Ctrl+K.">
        <Preview
          code={`<CommandDialog trigger="Search people and actions">
  <Command onAction={run}>
    <CommandInput aria-label="Search" placeholder="Type a name or an action…" />
    <CommandEmpty>No people or actions match.</CommandEmpty>
    <CommandList>
      <CommandGroup>
        <CommandGroupLabel>Actions</CommandGroupLabel>
        <CommandItem value="New project" icon={<PlusIcon />} shortcut="mod+n">New project</CommandItem>
      </CommandGroup>
    </CommandList>
    <CommandFooter />
  </Command>
</CommandDialog>`}
        >
          <Palette />
        </Preview>
      </Section>

      <Section title="Inline">
        <Preview code={`<Command onAction={assign}>…</Command>`} height="xl">
          <AssigneePicker />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
