import { type ChangeEvent, type ComponentProps, type ReactNode, useCallback, useMemo, useState } from "react"

import { Avatar } from "@envoyos/tide-ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@envoyos/tide-ui/dropdown-menu"
import { Kbd } from "@envoyos/tide-ui/kbd"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarSearch,
  SidebarSeparator,
  SidebarTrigger,
  useSidebar
} from "@envoyos/tide-ui/sidebar"
import { toast } from "@envoyos/tide-ui/toast"
import {
  CheckIcon,
  ChevronsUpDownIcon,
  CopyIcon,
  EllipsisIcon,
  FolderIcon,
  InboxIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  PlusIcon,
  SettingsIcon,
  UserIcon,
  UserPlusIcon,
  UsersIcon
} from "lucide-react"

import { avatar, PROJECTS, TEAM } from "./samples/team.ts"
import { SidebarView } from "./sidebar-views.tsx"

const MAIN = [
  { id: "dashboard", label: "Dashboard", Icon: LayoutDashboardIcon },
  { id: "inbox", label: "Inbox", Icon: InboxIcon, badge: "12" }
] as const

const SUB_PROJECTS = PROJECTS.slice(0, 3)
const COMPANIES = ["Acme Inc.", "Globex", "Initech"] as const

const PLUS = <PlusIcon aria-hidden="true" />
const INVITE = <UserPlusIcon aria-hidden="true" />
const COPY = <CopyIcon aria-hidden="true" />
const LOG_OUT = <LogOutIcon aria-hidden="true" />
const USER = <UserIcon aria-hidden="true" />
const SETTINGS = <SettingsIcon aria-hidden="true" />

const TITLES: Record<string, string> = {
  dashboard: "Dashboard",
  inbox: "Inbox",
  team: "Team",
  settings: "Settings",
  account: "Profile",
  ...Object.fromEntries(PROJECTS.map((project) => [project.id, project.name])),
  ...Object.fromEntries(TEAM.map((member) => [member.username, member.name]))
}

const titleOf = (id: string) => TITLES[id] ?? id

const runTeam = async (value: string) => {
  if (value === "copy") {
    await navigator.clipboard.writeText("https://app.example.com/join/7Hq2")
    toast.success("Invite link copied")
  }
  if (value === "invite") {
    toast("Opened the invite form")
  }
  if (value === "leave") {
    toast.warning("You left the team")
  }
}

const addWorkspace = () => toast("Opened the new workspace form")

// The menus open from the sidebar's own row parts, so they keep the sidebar's look and rail behaviour.
const renderRowAction = (props: ComponentProps<"button">) => <SidebarMenuAction {...props} showOnHover />
const renderAccountButton = (props: ComponentProps<"button">) => <SidebarMenuButton {...props} tooltip="Account" />

const WORKSPACES = TEAM.slice(1, 3)
const ME = TEAM[1]

function DemoItem({
  id,
  active,
  onSelect,
  tooltip,
  children
}: {
  readonly id: string
  readonly active: string
  readonly onSelect: (id: string) => void
  readonly tooltip: string
  readonly children: ReactNode
}) {
  const select = useCallback(() => onSelect(id), [id, onSelect])
  return (
    <SidebarMenuButton isActive={active === id} tooltip={tooltip} onClick={select}>
      {children}
    </SidebarMenuButton>
  )
}

function DemoSubItem({
  id,
  label,
  active,
  onSelect
}: {
  readonly id: string
  readonly label: string
  readonly active: string
  readonly onSelect: (id: string) => void
}) {
  const select = useCallback(() => onSelect(id), [id, onSelect])
  // The demo switches views in place; in an app, render your router's link here.
  const renderButton = useCallback(
    (props: Record<string, unknown>) => <button type="button" {...props} onClick={select} />,
    [select]
  )
  return (
    <SidebarMenuSubItem>
      <SidebarMenuSubButton render={renderButton} isActive={active === id}>
        <span>{label}</span>
      </SidebarMenuSubButton>
    </SidebarMenuSubItem>
  )
}

function DemoPage({ active }: { readonly active: string }) {
  const { collapsed } = useSidebar()
  return (
    <SidebarInset>
      <header className="flex h-14 shrink-0 items-center gap-2 px-3 shadow-[inset_0_-1px_0_var(--color-hairline)]">
        <SidebarTrigger />
        <span className="text-[15px] font-semibold text-fg">{titleOf(active)}</span>
        <span className="ms-auto hidden items-center gap-1.5 text-[13px] text-fg-subtle sm:flex">
          {collapsed ? "Rail" : "Expanded"}, press <Kbd size="sm">⌘</Kbd>
          <Kbd size="sm">B</Kbd>
        </span>
      </header>
      <div className="flex-1 overflow-y-auto p-4">
        <SidebarView active={active} />
      </div>
    </SidebarInset>
  )
}

/** The sidebar page's live demo: every item switches the page, and every menu and action runs. */
export function DemoSidebar({ loading = false }: { readonly loading?: boolean }) {
  const [active, setActive] = useState("dashboard")
  const [company, setCompany] = useState<string>(COMPANIES[0])
  const [query, setQuery] = useState("")
  const switchCompany = useCallback((value: string) => {
    if (value === "new") {
      toast("Opened the new workspace form")
      return
    }
    setCompany(value)
  }, [])
  const runAccount = useCallback((value: string) => {
    if (value === "signout") {
      toast("Signed out")
      return
    }
    setActive(value)
  }, [])
  const onQuery = useCallback((event: ChangeEvent<HTMLInputElement>) => setQuery(event.target.value), [])
  const needle = query.trim().toLowerCase()
  const main = MAIN.filter((item) => item.label.toLowerCase().includes(needle))
  const matches = useMemo(
    () => (needle === "" ? null : <span className="text-[12px] text-fg-subtle tabular">{main.length}</span>),
    [main.length, needle]
  )

  return (
    <>
      <Sidebar>
        <SidebarHeader>
          <DropdownMenu onAction={switchCompany}>
            <DropdownMenuTrigger
              bare
              aria-label={`Switch workspace, now ${company}`}
              className="flex h-9 w-full items-center gap-3 rounded-sm px-3 hover:bg-hover"
            >
              <span className="grid size-4 shrink-0 place-items-center rounded-[5px] bg-ink text-[10px] font-bold text-on-ink">
                {company.charAt(0)}
              </span>
              <span className="truncate text-[15px] font-semibold text-ink transition-opacity group-data-[collapsible=icon]/sidebar:opacity-0">
                {company}
              </span>
              <ChevronsUpDownIcon
                aria-hidden="true"
                className="ms-auto size-4 shrink-0 text-icon transition-opacity group-data-[collapsible=icon]/sidebar:opacity-0"
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-[240px]">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
                {COMPANIES.map((name) => (
                  <DropdownMenuItem key={name} value={name}>
                    {name}
                    {name === company ? <CheckIcon aria-label="Current" className="ms-auto text-accent" /> : null}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem value="new" icon={PLUS}>
                New workspace
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <SidebarSearch value={query} onChange={onQuery} end={matches} />
        </SidebarHeader>

        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>
              <span>Workspace</span>
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {loading ?
                  ["70%", "52%", "84%", "60%"].map((width) => (
                    <li key={width}>
                      <SidebarMenuSkeleton width={width} />
                    </li>
                  )) :
                  main.map(({ id, label, Icon, ...rest }) => (
                    <SidebarMenuItem key={id}>
                      <DemoItem id={id} active={active} onSelect={setActive} tooltip={label}>
                        <Icon aria-hidden="true" />
                        <span>{label}</span>
                      </DemoItem>
                      {"badge" in rest ? <SidebarMenuBadge variant="accent">{rest.badge}</SidebarMenuBadge> : null}
                    </SidebarMenuItem>
                  ))}
                {!loading && main.length === 0 ?
                  <li className="px-3 py-2 text-sm text-fg-subtle">Nothing matches “{query.trim()}”</li> :
                  null}
                <SidebarMenuItem collapsible defaultOpen>
                  <SidebarMenuButton tooltip="Projects">
                    <FolderIcon aria-hidden="true" />
                    <span className="flex-1">Projects</span>
                  </SidebarMenuButton>
                  <SidebarMenuSub>
                    {SUB_PROJECTS.map((project) => (
                      <DemoSubItem
                        key={project.id}
                        id={project.id}
                        label={project.name}
                        active={active}
                        onSelect={setActive}
                      />
                    ))}
                  </SidebarMenuSub>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <DemoItem id="team" active={active} onSelect={setActive} tooltip="Team">
                    <UsersIcon aria-hidden="true" />
                    <span>Team</span>
                  </DemoItem>
                  <SidebarMenuBadge>{TEAM.length}</SidebarMenuBadge>
                  <DropdownMenu onAction={runTeam}>
                    <DropdownMenuTrigger bare render={renderRowAction} aria-label="Team options">
                      <EllipsisIcon aria-hidden="true" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" side="right">
                      <DropdownMenuItem value="invite" icon={INVITE}>
                        Invite people
                      </DropdownMenuItem>
                      <DropdownMenuItem value="copy" icon={COPY}>
                        Copy invite link
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem value="leave" icon={LOG_OUT} destructive>
                        Leave team
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          <SidebarGroup collapsible>
            <SidebarGroupLabel>
              <span>Workspaces</span>
            </SidebarGroupLabel>
            <SidebarGroupAction aria-label="Add workspace" onClick={addWorkspace}>
              <PlusIcon aria-hidden="true" />
            </SidebarGroupAction>
            <SidebarGroupContent>
              <SidebarMenu>
                {WORKSPACES.map((member) => (
                  <SidebarMenuItem key={member.username}>
                    <DemoItem id={member.username} active={active} onSelect={setActive} tooltip={member.name}>
                      <Avatar
                        size="xs"
                        name={member.name}
                        src={avatar(member.username)}
                        className="size-4 opacity-100!"
                      />
                      <span>{member.name}</span>
                    </DemoItem>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarSeparator className="my-0" />
        <SidebarFooter className="shadow-none">
          <SidebarMenu>
            <SidebarMenuItem>
              <DemoItem id="settings" active={active} onSelect={setActive} tooltip="Settings">
                <SettingsIcon aria-hidden="true" />
                <span>Settings</span>
              </DemoItem>
            </SidebarMenuItem>
            {ME ?
              (
                <SidebarMenuItem>
                  <DropdownMenu onAction={runAccount}>
                    <DropdownMenuTrigger bare render={renderAccountButton} aria-label="Account">
                      <Avatar size="xs" name={ME.name} src={avatar(ME.username)} className="size-4 opacity-100!" />
                      <span className="flex min-w-0 flex-col text-start leading-tight">
                        <span className="truncate">{ME.name}</span>
                        <span className="truncate text-[12px] font-normal text-fg-subtle">{ME.email}</span>
                      </span>
                      <ChevronsUpDownIcon aria-hidden="true" className="ms-auto text-icon" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" side="top" className="w-[240px]">
                      <DropdownMenuItem value="account" icon={USER}>
                        Profile
                      </DropdownMenuItem>
                      <DropdownMenuItem value="settings" icon={SETTINGS} shortcut="mod+,">
                        Settings
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem value="signout" icon={LOG_OUT}>
                        Sign out
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </SidebarMenuItem>
              ) :
              null}
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
      <DemoPage active={active} />
    </>
  )
}
