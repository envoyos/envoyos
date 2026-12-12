import { Effect } from "effect"
import { useCallback, useState } from "react"

import { Avatar } from "@envoyos/ui/avatar"
import { Badge } from "@envoyos/ui/badge"

import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger
} from "@envoyos/ui/dropdown-menu"
import {
  BuildingIcon,
  CheckIcon,
  ChevronsUpDownIcon,
  CreditCardIcon,
  EllipsisIcon,
  KeyboardIcon,
  LogOutIcon,
  MonitorIcon,
  MoonIcon,
  SettingsIcon,
  SunIcon,
  SunMoonIcon,
  UserIcon
} from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

import { ConfirmDialog } from "../../docs/confirm-dialog.tsx"
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { ICONS } from "../../docs/overlays-icons.tsx"
import { avatar } from "../../docs/samples/team.ts"
import { TaskViewMenu } from "../../docs/task-view-menu.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Dropdown menu",
  group: "Menus",
  order: 1,
  lead: "A menu of actions that opens from a trigger.",
  uses: ["@ui-sdk/react/menu", "web-haptics"]
}

const SUN = <SunIcon aria-hidden="true" />
const MOON = <MoonIcon aria-hidden="true" />
const MONITOR = <MonitorIcon aria-hidden="true" />
const SUN_MOON = <SunMoonIcon aria-hidden="true" />
const SETTINGS = <SettingsIcon aria-hidden="true" />
const USER = <UserIcon aria-hidden="true" />
const CARD = <CreditCardIcon aria-hidden="true" />
const KEYBOARD = <KeyboardIcon aria-hidden="true" />
const LOG_OUT = <LogOutIcon aria-hidden="true" />

const ME = { name: "Guillermo Rauch", username: "rauchg", email: "guillermo@example.com" } as const

const APPEARANCE = { system: "System", light: "Light", dark: "Dark" } as const

type Appearance = keyof typeof APPEARANCE

const isAppearance = (value: string | null): value is Appearance =>
  value === "system" || value === "light" || value === "dark"

const archiveSlowly = () => Effect.runPromise(Effect.sleep(1500))
const openSettings = () => toast("Opened settings")

const MANY_WORKSPACES = [
  "Acme Inc.",
  "Globex",
  "Initech",
  "Umbrella",
  "Hooli",
  "Stark Industries",
  "Wayne Enterprises",
  "Soylent",
  "Vandelay Industries",
  "Pied Piper",
  "Dunder Mifflin",
  "Wonka Industries",
  "Cyberdyne",
  "Oscorp"
] as const

function ProjectActions({ tone = "theme" }: { readonly tone?: "theme" | "dark" }) {
  const [confirming, setConfirming] = useState(false)
  const run = useCallback((value: string) => {
    if (value === "new") {
      toast.success("Created a task in Website")
    }
    if (value === "duplicate") {
      toast("Duplicated Website as Website copy")
    }
    if (value === "open") {
      toast("Opened Website in a new tab")
    }
    if (value === "delete") {
      setConfirming(true)
    }
  }, [])
  const archive = useCallback(async () => {
    await archiveSlowly()
    toast("Archived Website", { action: { label: "Undo", onAction: () => toast.success("Restored Website") } })
  }, [])
  const remove = useCallback(() => toast.success("Deleted Website"), [])
  return (
    <>
      <DropdownMenu onAction={run}>
        <DropdownMenuTrigger size="icon" variant="soft" aria-label="Project actions">
          <EllipsisIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent tone={tone} align="end">
          <DropdownMenuItem value="new" icon={ICONS.plus} shortcut="mod+n">
            New task
          </DropdownMenuItem>
          <DropdownMenuItem value="duplicate" icon={ICONS.copy} shortcut="mod+d">
            Duplicate
          </DropdownMenuItem>
          <DropdownMenuItem value="open" icon={ICONS.external}>
            Open in a new tab
          </DropdownMenuItem>
          <DropdownMenuItem icon={ICONS.qr} disabled>
            QR code (needs a published project)
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem icon={ICONS.archive} onSelect={archive}>
            Archive
          </DropdownMenuItem>
          <DropdownMenuItem value="delete" icon={ICONS.trash} destructive>
            Delete project
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Delete the Website project?"
        description="Its 24 tasks and every file in it are deleted for good."
        onConfirm={remove}
      />
    </>
  )
}

function AppearanceMenu() {
  const [appearance, setAppearance] = useState<Appearance>("system")
  const change = useCallback((value: string | null) => {
    if (isAppearance(value)) {
      setAppearance(value)
    }
  }, [])
  return (
    <DropdownMenu>
      <DropdownMenuTrigger size="icon" variant="secondary" shape="pill" aria-label="More">
        <EllipsisIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[240px]">
        <DropdownMenuSub>
          <DropdownMenuSubTrigger icon={SUN_MOON}>
            Appearance
            <span className="ms-auto font-normal text-fg-subtle">{APPEARANCE[appearance]}</span>
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-[200px]">
            <DropdownMenuRadioGroup value={appearance} onValueChange={change}>
              <DropdownMenuRadioItem value="system" icon={MONITOR}>
                System
              </DropdownMenuRadioItem>
              <DropdownMenuSeparator />
              <DropdownMenuRadioItem value="light" icon={SUN}>
                Light
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="dark" icon={MOON}>
                Dark
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem icon={SETTINGS} shortcut="mod+," onSelect={openSettings}>
          Settings
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const runMixed = (value: string) => toast(`Chose “${value}”`)

function MixedRows() {
  return (
    <DropdownMenu onAction={runMixed}>
      <DropdownMenuTrigger variant="secondary">Every row type</DropdownMenuTrigger>
      <DropdownMenuContent className="w-[260px]">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Website</DropdownMenuLabel>
          <DropdownMenuItem value="With an icon" icon={ICONS.copy} shortcut="mod+c">
            With an icon
          </DropdownMenuItem>
          <DropdownMenuItem value="Without an icon">Without an icon</DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger icon={ICONS.share}>Submenu</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem value="Copy link" icon={ICONS.copy}>
                Copy link
              </DropdownMenuItem>
              <DropdownMenuItem value="Plain row">Plain row</DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem value="notifications" defaultChecked>
          Checkbox, no icon
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem value="lock" icon={ICONS.lock}>
          Checkbox with an icon
        </DropdownMenuCheckboxItem>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup defaultValue="day">
          <DropdownMenuLabel>Email summary</DropdownMenuLabel>
          <DropdownMenuRadioItem value="day">Every morning</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="week">Once a week</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem value="Destructive" icon={ICONS.trash} destructive>
          Destructive
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function LongMenu() {
  const [workspace, setWorkspace] = useState<string>(MANY_WORKSPACES[0])
  const choose = useCallback((value: string) => {
    if (value === "add") {
      toast("Opened the new workspace form")
      return
    }
    setWorkspace(value)
  }, [])
  return (
    <DropdownMenu onAction={choose}>
      <DropdownMenuTrigger variant="secondary">
        <BuildingIcon aria-hidden="true" />
        {workspace}
        <ChevronsUpDownIcon aria-hidden="true" className="text-icon" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="max-h-[min(var(--available-height),320px)]">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{MANY_WORKSPACES.length} workspaces</DropdownMenuLabel>
          {MANY_WORKSPACES.map((name) => (
            <DropdownMenuItem key={name} value={name}>
              {name}
              {name === workspace ? <CheckIcon aria-label="Current" className="ms-auto text-accent" /> : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem value="add" icon={ICONS.plus}>
          Add a workspace with a much longer label than usual
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const ACCOUNT_ACTIONS: Record<string, string> = {
  profile: "Opened your profile",
  billing: "Opened billing",
  settings: "Opened settings",
  shortcuts: "Opened keyboard shortcuts",
  signout: "Signed out"
}

const runAccount = (value: string) => toast(ACCOUNT_ACTIONS[value] ?? value)

function AccountMenu() {
  return (
    <DropdownMenu onAction={runAccount}>
      <DropdownMenuTrigger bare className="rounded-full" aria-label="Account">
        <Avatar name={ME.name} src={avatar(ME.username)} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[260px]">
        <div className="flex items-center gap-3 px-2.5 py-2">
          <Avatar name={ME.name} src={avatar(ME.username)} size="sm" />
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-semibold">{ME.name}</span>
            <span className="truncate text-[13px] text-fg-muted">{ME.email}</span>
          </span>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem value="profile" icon={USER} shortcut="mod+shift+p">
          Profile
        </DropdownMenuItem>
        <DropdownMenuItem value="billing" icon={CARD}>
          Billing
          <Badge size="sm" tone="accent" className="ms-auto">
            Team
          </Badge>
        </DropdownMenuItem>
        <DropdownMenuItem value="settings" icon={SETTINGS} shortcut="mod+,">
          Settings
        </DropdownMenuItem>
        <DropdownMenuItem value="shortcuts" icon={KEYBOARD} shortcut="?">
          Keyboard shortcuts
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem value="signout" icon={LOG_OUT}>
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const PROPS = [
  {
    name: "presentation",
    type: "\"popover\" | \"sheet\" | \"auto\"",
    default: "\"auto\"",
    description: "On DropdownMenu: a bottom sheet on touch screens."
  },
  {
    name: "tone",
    type: "\"theme\" | \"dark\"",
    default: "\"theme\"",
    description: "On DropdownMenuContent: keeps the menu dark in both themes."
  },
  {
    name: "onAction",
    type: "(value, details) => unknown",
    description: "On DropdownMenu: runs with the chosen value."
  },
  {
    name: "icon",
    type: "ReactNode",
    description: "On items: an icon before the label."
  },
  {
    name: "shortcut",
    type: "string",
    description: "On items: a shortcut hint. Your app binds the keys."
  },
  {
    name: "destructive",
    type: "boolean",
    default: "false",
    description: "On items: red styling for destructive actions."
  },
  {
    name: "closeOnSelect",
    type: "boolean",
    description: "Checkbox and radio items stay open by default."
  },
  {
    name: "side / align / sideOffset",
    type: "Side / Align / number",
    default: "\"bottom\" / \"center\" / 6",
    description: "On DropdownMenuContent."
  }
] as const

export default function DropdownMenuPage() {
  return (
    <>
      <Section title="Actions">
        <Preview
          code={`<DropdownMenu onAction={run}>
  <DropdownMenuTrigger size="icon" aria-label="Project actions"><EllipsisIcon /></DropdownMenuTrigger>
  <DropdownMenuContent align="end">
    <DropdownMenuItem value="new" icon={<PlusIcon />} shortcut="mod+n">New task</DropdownMenuItem>
    <DropdownMenuItem icon={<QrCodeIcon />} disabled>QR code</DropdownMenuItem>
    <DropdownMenuSeparator />
    <DropdownMenuItem value="delete" icon={<TrashIcon />} destructive>Delete project</DropdownMenuItem>
  </DropdownMenuContent>
</DropdownMenu>`}
        >
          <ProjectActions />
        </Preview>
      </Section>

      <Section title="Account menu">
        <Preview
          code={`<DropdownMenu onAction={run}>
  <DropdownMenuTrigger bare aria-label="Account"><Avatar name="Guillermo Rauch" src={…} /></DropdownMenuTrigger>
  <DropdownMenuContent align="end">
    <DropdownMenuItem value="profile" icon={<UserIcon />} shortcut="mod+shift+p">Profile</DropdownMenuItem>
    …
    <DropdownMenuItem value="signout" icon={<LogOutIcon />}>Sign out</DropdownMenuItem>
  </DropdownMenuContent>
</DropdownMenu>`}
        >
          <AccountMenu />
        </Preview>
      </Section>

      <Section title="Checkboxes and radios">
        <Preview
          height="lg"
          code={`<DropdownMenuCheckboxItem value="completed" checked={completed} onCheckedChange={setCompleted}>Completed</DropdownMenuCheckboxItem>
<DropdownMenuRadioItem value="newest">Newest</DropdownMenuRadioItem>`}
        >
          <TaskViewMenu />
        </Preview>
      </Section>

      <Section title="Alignment">
        <Preview
          code={`<DropdownMenuItem>Without an icon</DropdownMenuItem>\n<DropdownMenuCheckboxItem value="notifications">Checkbox, no icon</DropdownMenuCheckboxItem>`}
        >
          <MixedRows />
        </Preview>
      </Section>

      <Section title="Submenus">
        <Preview
          code={`<DropdownMenuSub>
  <DropdownMenuSubTrigger icon={<SunMoonIcon />}>Appearance</DropdownMenuSubTrigger>
  <DropdownMenuSubContent>
    <DropdownMenuRadioGroup value={appearance} onValueChange={setAppearance}>
      <DropdownMenuRadioItem value="system" icon={<MonitorIcon />}>System</DropdownMenuRadioItem>
      …
    </DropdownMenuRadioGroup>
  </DropdownMenuSubContent>
</DropdownMenuSub>`}
        >
          <AppearanceMenu />
        </Preview>
      </Section>

      <Section title="Long menus">
        <Preview code={`<DropdownMenuContent className="max-h-[320px]">…</DropdownMenuContent>`}>
          <LongMenu />
        </Preview>
      </Section>

      <Section title="Dark tone">
        <Preview code={`<DropdownMenuContent tone="dark">…</DropdownMenuContent>`} stage="dots">
          <ProjectActions tone="dark" />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
