/**
 * One navigation tree for the desktop sidebar and mobile drawer, built on the kit sidebar.
 * @stability unstable
 * @since 0.0.1
 */
import { identity, IdentityMark } from "@envoyos/react-host/IdentityMark"
import { useOwnerIdentity } from "@envoyos/react-host/Owner"
import { IconButton } from "@envoyos/ui/icon-button"
import {
  ArrowLeftIcon,
  MenuIcon,
  Search,
  SettingsIcon,
  SlidersHorizontalIcon,
  StarIcon,
  type SystemIcon,
  X
} from "@envoyos/ui/icons"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar as useKitSidebar
} from "@envoyos/ui/sidebar"
import { ThemeSwitch } from "@envoyos/ui/theme"
import { useRouterState } from "@tanstack/react-router"
import { lazy, Suspense, useEffect, useRef, useState } from "react"

import type { Screen } from "../../../providers/ScreenContext.tsx"
import type { useSidebar } from "../hooks/useSidebar.ts"
import type { Page } from "../model/pages.ts"
import { destination, parentOf, settingsLinks, settingsPages } from "../model/sidebar.ts"

// The preferences open from a menu, so their reorder list stays off the landing chunk until the first open.
const SidebarPreferences = lazy(() =>
  import("./SidebarPreferences.tsx").then(({ SidebarPreferences }) => ({ default: SidebarPreferences }))
)

/**
 * Opens the navigation drawer on narrow screens. It lives in the page header, outside the sidebar.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function OpenNavigation() {
  const { openMobile, setOpenMobile } = useKitSidebar()

  return (
    <IconButton
      className="md:hidden"
      aria-expanded={openMobile}
      aria-label="Open navigation"
      onClick={() => setOpenMobile(true)}
    >
      <MenuIcon size={17} />
    </IconButton>
  )
}

/**
 * Keep the selected item visible when arriving from a deep link. The desktop sidebar hides completely when collapsed
 * and follows the pointer while its edge is dragged; on narrow screens the kit shows it as a drawer.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Navigation(
  {
    page,
    href,
    collapsed,
    search,
    preview,
    current,
    area,
    unread,
    intelligence,
    sidebar
  }: {
    sidebar: ReturnType<typeof useSidebar>
    current: { key: string; name: string }
    area: string
    unread: number
    intelligence: Page
    page: Page
    href: Screen["href"]
    collapsed: boolean
    search: () => void
    preview: boolean
  }
) {
  const owner = useOwnerIdentity(preview, "console")
  const consoleName = identity?.apps.console?.name ?? "Console"
  const settings = settingsPages.has(page)
  // The pending URL can change before the active page switches to Settings.
  const url = useRouterState({ select: (state) => state.status === "idle" ? state.location.href : undefined })
  const previous = useRef(href("overview"))
  const { favorites, pin, visible, layout, shortcuts } = sidebar
  const { isMobile, openMobile, setOpenMobile } = useKitSidebar()
  const rail = useRef<HTMLDivElement>(null)
  const [customizing, setCustomizing] = useState(false)
  // Stays mounted after the first open, so the dialog can animate closed.
  const [customized, setCustomized] = useState(false)
  // A folded group opens for the page inside it, until the owner folds it on that page.
  const [folded, setFolded] = useState("")
  const pinned = favorites.includes(current.key)
  const active = settings ? area : parentOf(page)[0]
  const close = () => setOpenMobile(false)

  useEffect(() => {
    rail.current?.querySelectorAll("a[aria-current]").forEach((link) => link.scrollIntoView({ block: "nearest" }))
    if (!settings && url) previous.current = url
  }, [url, collapsed, settings, openMobile])

  function link([key, name, Icon]: readonly [string, string, SystemIcon]) {
    const shortcut = shortcuts.find((item) => item.key === key)
    const to = shortcut?.href ?? (key === "usage" ? href(intelligence) : destination(key, href))
    const selected = shortcut ? current.key === key && !visible.includes(active) : active === key

    return (
      <SidebarMenuItem key={key}>
        <SidebarMenuButton render={<a href={to} title={name} />} isActive={selected}>
          <Icon size={15} />
          <span>{name}</span>
          {key === "inbox" && unread > 0 && (
            <SidebarMenuBadge aria-label={unread === 1 ? "1 unread message" : unread + " unread messages"}>
              {unread}
            </SidebarMenuBadge>
          )}
        </SidebarMenuButton>
      </SidebarMenuItem>
    )
  }

  const destinations = settings
    ? settingsLinks.map(([name, links]) => ({ name, links }))
    : layout.map(({ name, entries }) => ({
      name,
      links: entries.filter(([key]) => name === "Favorites" || visible.includes(key))
    })).filter(({ links }) => links.length)

  return (
    <>
      <Sidebar collapsible="offcanvas" label={settings ? "Settings" : consoleName} className="py-2">
        <SidebarHeader className="h-11 flex-row items-center gap-1 px-3.5 py-0 [&_a]:flex [&_a]:flex-1 [&_a]:items-center [&_a]:gap-2 [&_a]:text-sm [&_a]:font-[550] [&_svg]:rounded-sm">
          {settings ?
            (
              <a
                aria-label={"Back to " + consoleName}
                href={previous.current}
                onClick={close}
                className="focus-ring -ml-2 h-full min-w-0 rounded-md pl-2 text-fg-muted hover:text-ink"
              >
                <ArrowLeftIcon className="shrink-0" size={16} />
                <span className="truncate">{consoleName}</span>
              </a>
            ) :
            (
              <a href={href("overview")} className="min-w-0" onClick={close}>
                <IdentityMark app="console" size={21} fallback={owner?.image} />
                <span className="truncate">
                  {owner?.name ?? identity?.name ?? "Workspace"}
                </span>
              </a>
            )}
          <IconButton
            aria-label={"Search " + consoleName}
            shortcut="mod+k"
            onClick={() => {
              close()
              search()
            }}
          >
            <Search size={16} />
          </IconButton>
          <IconButton
            aria-label={pinned ? "Unpin page" : "Pin page"}
            aria-pressed={pinned}
            title={pinned ? "Remove from favorites" : "Add to favorites"}
            onClick={() => pin(current.key, current.name)}
          >
            <StarIcon size={15} fill={pinned ? "currentColor" : "none"} />
          </IconButton>
          {isMobile && (
            <IconButton aria-label="Close navigation" onClick={close}>
              <X size={15} />
            </IconButton>
          )}
        </SidebarHeader>
        <SidebarContent className="pt-2 [scrollbar-width:thin]">
          <div ref={rail}>
            {settings && <h2 className="px-2 mb-3 text-sm font-semibold">Settings</h2>}
            <div className="divide-y divide-hairline">
              {destinations.map(({ name, links }) =>
                name === "Advanced" ?
                  (
                    <SidebarGroup
                      key={name}
                      className="py-2"
                      collapsible
                      open={links.some(([key]) => key === active) ? folded !== active : sidebar.advanced}
                      onOpenChange={(open) => {
                        sidebar.setAdvanced(open)
                        setFolded(open ? "" : active)
                      }}
                    >
                      <SidebarGroupLabel className="px-2">
                        <span>{name}</span>
                      </SidebarGroupLabel>
                      <SidebarGroupContent>
                        <SidebarMenu>{links.map(link)}</SidebarMenu>
                      </SidebarGroupContent>
                    </SidebarGroup>
                  ) :
                  (
                    <SidebarGroup key={name} className="py-3 first:pt-0">
                      {((settings && name !== "Workspace") || name === "Favorites") && (
                        <SidebarGroupLabel role="heading" aria-level={2}>{name}</SidebarGroupLabel>
                      )}
                      <SidebarMenu>{links.map(link)}</SidebarMenu>
                    </SidebarGroup>
                  )
              )}
            </div>
          </div>
        </SidebarContent>
        {!settings && (
          <a
            className="mx-3 mb-2 flex h-7 items-center gap-2 rounded-md px-2 font-medium text-fg-muted hover:bg-hover hover:text-ink focus-ring max-md:h-10"
            href={href("settings")}
            onClick={close}
          >
            <SettingsIcon size={15} />Settings
          </a>
        )}
        <SidebarFooter className="mx-3 mt-0 flex-row items-center justify-between px-1 pt-2 pb-0">
          <ThemeSwitch className="w-28" />
          {!settings && (
            <a href={href("updates")} onClick={close} className="text-xs text-fg-muted hover:text-ink">Updates</a>
          )}
          <IconButton
            aria-label="Customize sidebar"
            onClick={() => {
              setCustomized(true)
              setCustomizing(true)
            }}
          >
            <SlidersHorizontalIcon size={16} />
          </IconButton>
        </SidebarFooter>
      </Sidebar>
      {customized && (
        <Suspense>
          <SidebarPreferences open={customizing} setOpen={setCustomizing} sidebar={sidebar} />
        </Suspense>
      )}
    </>
  )
}
