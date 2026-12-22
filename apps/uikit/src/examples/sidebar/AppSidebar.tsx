/**
 * Sidebar example: app navigation with a workspace switcher, search, groups, row menus and an account menu.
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
import { CopyButton } from "@envoyos/ui/copy-button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@envoyos/ui/dropdown-menu"
import {
  CheckIcon,
  ChevronsUpDownIcon,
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
} from "@envoyos/ui/icons"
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
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarSearch,
  SidebarSeparator,
  SidebarTrigger
} from "@envoyos/ui/sidebar"
import { toast } from "@envoyos/ui/toast"
import { useState } from "react"

const COMPANIES = ["Acme Inc.", "Globex", "Initech"]

const PROJECTS = [
  { id: "website", name: "Website", description: "Marketing site and docs." },
  { id: "mobile", name: "Mobile app", description: "iOS and Android." },
  { id: "design", name: "Design system", description: "Tokens and components." }
]

const WORKSPACES = [
  { id: "tomas", name: "Tomás Reyes", description: "Tomás’s personal workspace." },
  { id: "mira", name: "Mira Okafor", description: "Mira’s personal workspace." }
]

const PAGES = [
  { id: "dashboard", name: "Dashboard", description: "24 open tasks, 6 due this week." },
  { id: "inbox", name: "Inbox", description: "12 unread messages." },
  { id: "team", name: "Team", description: "13 members and 2 pending invites." },
  { id: "settings", name: "Settings", description: "Notifications, theme and language." },
  { id: "account", name: "Profile", description: "Ana Silva, Owner, ana@example.com." },
  ...PROJECTS,
  ...WORKSPACES
]

const INVITE_LINK = "https://app.example.com/join/7Hq2"

/**
 * App navigation with a workspace switcher, search, groups, row menus and an account menu.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function AppSidebar() {
  const [active, setActive] = useState("dashboard")
  const [company, setCompany] = useState("Acme Inc.")
  const [query, setQuery] = useState("")
  const [leaving, setLeaving] = useState(false)

  const needle = query.trim().toLowerCase()
  const matches = (name: string) => name.toLowerCase().includes(needle)

  const projectsMatch = matches("Projects")
  const projects = projectsMatch ? PROJECTS : PROJECTS.filter((project) => matches(project.name))
  const workspaces = WORKSPACES.filter((workspace) => matches(workspace.name))
  const showDashboard = matches("Dashboard")
  const showInbox = matches("Inbox")
  const showTeam = matches("Team")
  const showProjects = projectsMatch || projects.length > 0
  const shownCount = [showDashboard, showInbox, showTeam].filter(Boolean).length + projects.length + workspaces.length

  const page = PAGES.find((item) => item.id === active)

  const switchCompany = (value: string) => {
    if (value === "new") {
      toast("Opened the new workspace form")

      return
    }

    setCompany(value)
  }

  const runTeam = (value: string) => {
    if (value === "invite") toast("Opened the invite form")
    if (value === "leave") setLeaving(true)
  }

  const runAccount = (value: string) => {
    if (value === "signout") {
      toast("Signed out")

      return
    }

    setActive(value)
  }

  return (
    <div className="h-[560px] w-full overflow-hidden rounded-xl bg-bg shadow-hairline">
      <SidebarProvider contained>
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
                <span className="truncate text-[15px] font-semibold text-ink transition-opacity group-data-[collapsible=icon]/sidebar:hidden">
                  {company}
                </span>
                <ChevronsUpDownIcon
                  aria-hidden="true"
                  className="ms-auto size-4 shrink-0 text-icon transition-opacity group-data-[collapsible=icon]/sidebar:hidden"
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
                <DropdownMenuItem value="new" icon={<PlusIcon aria-hidden="true" />}>
                  New workspace
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <SidebarSearch
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              end={needle === "" ? null : <span className="text-[12px] text-fg-subtle tabular">{shownCount}</span>}
            />
          </SidebarHeader>

          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupLabel>
                <span>Workspace</span>
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {showDashboard ?
                    (
                      <SidebarMenuItem>
                        <SidebarMenuButton
                          isActive={active === "dashboard"}
                          tooltip="Dashboard"
                          onClick={() => setActive("dashboard")}
                        >
                          <LayoutDashboardIcon aria-hidden="true" />
                          <span>Dashboard</span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    ) :
                    null}
                  {showInbox ?
                    (
                      <SidebarMenuItem>
                        <SidebarMenuButton
                          isActive={active === "inbox"}
                          tooltip="Inbox"
                          onClick={() => setActive("inbox")}
                        >
                          <InboxIcon aria-hidden="true" />
                          <span>Inbox</span>
                        </SidebarMenuButton>
                        <SidebarMenuBadge variant="accent">12</SidebarMenuBadge>
                      </SidebarMenuItem>
                    ) :
                    null}
                  {showProjects ?
                    (
                      <SidebarMenuItem collapsible defaultOpen>
                        <SidebarMenuButton tooltip="Projects">
                          <FolderIcon aria-hidden="true" />
                          <span className="flex-1">Projects</span>
                        </SidebarMenuButton>
                        <SidebarMenuSub>
                          {projects.map((project) => (
                            <SidebarMenuSubItem key={project.id}>
                              {/* The demo switches views in place; in an app, render your router's link here. */}
                              <SidebarMenuSubButton
                                render={<button type="button" />}
                                isActive={active === project.id}
                                onClick={() => setActive(project.id)}
                              >
                                <span>{project.name}</span>
                              </SidebarMenuSubButton>
                            </SidebarMenuSubItem>
                          ))}
                        </SidebarMenuSub>
                      </SidebarMenuItem>
                    ) :
                    null}
                  {showTeam ?
                    (
                      <SidebarMenuItem>
                        <SidebarMenuButton
                          isActive={active === "team"}
                          tooltip="Team"
                          onClick={() => setActive("team")}
                        >
                          <UsersIcon aria-hidden="true" />
                          <span>Team</span>
                        </SidebarMenuButton>
                        <SidebarMenuBadge>13</SidebarMenuBadge>
                        <DropdownMenu onAction={runTeam}>
                          {/* The menu opens from the row's own action, so it keeps the sidebar's look in the rail. */}
                          <DropdownMenuTrigger
                            bare
                            render={(props) => <SidebarMenuAction {...props} showOnHover />}
                            aria-label="Team options"
                          >
                            <EllipsisIcon aria-hidden="true" />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start" side="right">
                            <DropdownMenuItem value="invite" icon={<UserPlusIcon aria-hidden="true" />}>
                              Invite people
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem value="leave" icon={<LogOutIcon aria-hidden="true" />} destructive>
                              Leave team
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </SidebarMenuItem>
                    ) :
                    null}
                  {shownCount === 0 ?
                    <li className="px-3 py-2 text-sm text-fg-subtle">Nothing matches “{query.trim()}”</li> :
                    null}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>

            {workspaces.length > 0 ?
              (
                <SidebarGroup collapsible>
                  <SidebarGroupLabel>
                    <span>Workspaces</span>
                  </SidebarGroupLabel>
                  <SidebarGroupAction
                    aria-label="Add workspace"
                    onClick={() => toast("Opened the new workspace form")}
                  >
                    <PlusIcon aria-hidden="true" />
                  </SidebarGroupAction>
                  <SidebarGroupContent>
                    <SidebarMenu>
                      {workspaces.map((workspace) => (
                        <SidebarMenuItem key={workspace.id}>
                          <SidebarMenuButton
                            isActive={active === workspace.id}
                            tooltip={workspace.name}
                            onClick={() => setActive(workspace.id)}
                          >
                            <Avatar size="xs" name={workspace.name} className="size-4 opacity-100!" />
                            <span>{workspace.name}</span>
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      ))}
                    </SidebarMenu>
                  </SidebarGroupContent>
                </SidebarGroup>
              ) :
              null}
          </SidebarContent>

          <SidebarSeparator className="my-0" />
          <SidebarFooter className="shadow-none">
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={active === "settings"}
                  tooltip="Settings"
                  onClick={() => setActive("settings")}
                >
                  <SettingsIcon aria-hidden="true" />
                  <span>Settings</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <DropdownMenu onAction={runAccount}>
                  <DropdownMenuTrigger
                    bare
                    render={(props) => <SidebarMenuButton {...props} tooltip="Account" />}
                    aria-label="Account"
                  >
                    <Avatar size="xs" name="Ana Silva" className="size-4 opacity-100!" />
                    <span className="flex min-w-0 flex-col text-start leading-tight">
                      <span className="truncate">Ana Silva</span>
                      <span className="truncate text-[12px] font-normal text-fg-subtle">ana@example.com</span>
                    </span>
                    <ChevronsUpDownIcon aria-hidden="true" className="ms-auto text-icon" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" side="top" className="w-[240px]">
                    <DropdownMenuItem value="account" icon={<UserIcon aria-hidden="true" />}>
                      Profile
                    </DropdownMenuItem>
                    <DropdownMenuItem value="settings" icon={<SettingsIcon aria-hidden="true" />} shortcut="mod+,">
                      Settings
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem value="signout" icon={<LogOutIcon aria-hidden="true" />}>
                      Sign out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarFooter>
        </Sidebar>

        <SidebarInset>
          <header className="flex h-14 shrink-0 items-center gap-2 px-3 shadow-[inset_0_-1px_0_var(--color-hairline)]">
            {/* Its tooltip shows the toggle shortcut, written for the reader's platform. */}
            <SidebarTrigger />
            <span className="text-[15px] font-semibold text-fg">{page?.name}</span>
          </header>
          <div className="flex flex-1 flex-col items-start gap-3 overflow-y-auto p-4 text-sm text-fg-muted">
            {page?.description}
            {active === "team" ? <CopyButton value={INVITE_LINK} label="Copy invite link" variant="secondary" /> : null}
          </div>
        </SidebarInset>
      </SidebarProvider>

      <AlertDialog open={leaving} onOpenChange={setLeaving}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave the team?</AlertDialogTitle>
            <AlertDialogDescription>
              You lose access to its projects until someone invites you again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction action={() => toast("You left the team")}>Leave team</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
