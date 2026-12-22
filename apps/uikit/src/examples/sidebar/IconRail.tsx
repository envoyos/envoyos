/**
 * Sidebar example: a sidebar that starts collapsed to its icon rail, with tooltips naming each item.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { FolderIcon, InboxIcon, LayoutDashboardIcon, SettingsIcon, UsersIcon } from "@envoyos/ui/icons"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger
} from "@envoyos/ui/sidebar"

const ITEMS = [
  { id: "dashboard", name: "Dashboard", Icon: LayoutDashboardIcon },
  { id: "inbox", name: "Inbox", Icon: InboxIcon },
  { id: "projects", name: "Projects", Icon: FolderIcon },
  { id: "team", name: "Team", Icon: UsersIcon }
]

/**
 * A sidebar that starts collapsed to its icon rail, with tooltips naming each item.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function IconRail() {
  const [active, setActive] = useState("dashboard")
  const page = active === "settings" ? "Settings" : ITEMS.find((item) => item.id === active)?.name

  return (
    <div className="h-[560px] w-full overflow-hidden rounded-xl bg-bg shadow-hairline">
      {/* Only one sidebar on a page should own the toggle shortcut. */}
      <SidebarProvider contained defaultOpen={false} shortcut={false}>
        <Sidebar>
          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupContent>
                <SidebarMenu>
                  {ITEMS.map(({ id, name, Icon }) => (
                    <SidebarMenuItem key={id}>
                      <SidebarMenuButton isActive={active === id} tooltip={name} onClick={() => setActive(id)}>
                        <Icon aria-hidden="true" />
                        <span>{name}</span>
                      </SidebarMenuButton>
                      {id === "inbox" ? <SidebarMenuBadge variant="accent">12</SidebarMenuBadge> : null}
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>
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
            </SidebarMenu>
          </SidebarFooter>
        </Sidebar>
        <SidebarInset>
          <header className="flex h-14 shrink-0 items-center gap-2 px-3 shadow-[inset_0_-1px_0_var(--color-hairline)]">
            <SidebarTrigger />
            <span className="text-[15px] font-semibold text-fg">{page}</span>
          </header>
        </SidebarInset>
      </SidebarProvider>
    </div>
  )
}
