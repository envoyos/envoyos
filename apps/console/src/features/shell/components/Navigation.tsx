/**
 * One navigation tree for the desktop sidebar and mobile drawer.
 * @stability unstable
 * @since 0.0.1
 */
import { identity, IdentityMark } from "@envoyos/react-host/IdentityMark"
import { useOwner } from "@envoyos/react-host/Owner"
import { IconButton } from "@envoyos/ui/icon-button"
import {
  ArrowLeftIcon,
  Search,
  SettingsIcon,
  SlidersHorizontalIcon,
  StarIcon,
  type SystemIcon,
  X
} from "@envoyos/ui/icons"
import { ThemeSwitch } from "@envoyos/ui/theme"
import { useRouterState } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import type { Screen } from "../../../providers/ScreenContext.tsx"
import type { useSidebar } from "../hooks/useSidebar.ts"
import { destination, parentOf, settingsLinks, settingsPages } from "../model/sidebar.ts"

import type { Page } from "../model/pages.ts"
import { SidebarPreferences } from "./SidebarPreferences.tsx"

const sidebarWidth = 244

/**
 * Keep the selected item visible when arriving from a deep link.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Navigation(
  {
    page,
    href,
    collapsed,
    setCollapsed,
    open,
    close,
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
    setCollapsed: (closed: boolean) => void
    open: boolean
    close: () => void
    search: () => void
    preview: boolean
  }
) {
  const owner = useOwner(preview, "console")
  const consoleName = identity?.apps.console?.name ?? "Console"
  const settings = settingsPages.has(page)
  // The pending URL can change before the active page switches to Settings.
  const url = useRouterState({ select: (s) => s.status === "idle" ? s.location.href : undefined })
  const previous = useRef(href("overview"))
  const origin = useRef(0)
  const [dragWidth, setDragWidth] = useState<number>()
  const dragging = dragWidth !== undefined
  const { favorites, pin, visible, layout, shortcuts } = sidebar
  const rail = useRef<HTMLElement>(null)
  const dismiss = useRef<HTMLButtonElement>(null)
  const [customizing, setCustomizing] = useState(false)
  const pinned = favorites.includes(current.key)
  const active = settings ? area : parentOf(page)[0]

  useEffect(() => {
    rail.current?.querySelectorAll("a[aria-current]").forEach((el) => el.scrollIntoView({ block: "nearest" }))
    if (!settings && url) previous.current = url
  }, [url, collapsed, settings, open])

  useEffect(() => {
    if (open) dismiss.current?.focus()
  }, [open])

  function link([key, name, Icon]: readonly [string, string, SystemIcon]) {
    const shortcut = shortcuts.find((item) => item.key === key)
    const to = shortcut?.href ?? (key === "usage" ? href(intelligence) : destination(key, href))
    const selected = shortcut ? current.key === key && !visible.includes(active) : active === key

    return (
      <a key={key} href={to} aria-current={selected ? "page" : undefined} onClick={close} title={name}>
        <Icon size={15} className="shrink-0" />
        <span className="truncate">{name}</span>
        {key === "inbox" && unread > 0 && (
          <span
            className="ml-auto min-w-5 rounded-md bg-selected px-1 text-center text-xs tabular-nums"
            aria-label={unread === 1 ? "1 unread message" : unread + " unread messages"}
          >
            {unread}
          </span>
        )}
      </a>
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
      {open && <button aria-label="Dismiss navigation" className="fixed inset-0 z-30 bg-black/40" onClick={close} />}
      <div
        className="relative shrink-0 max-md:contents"
        style={{ width: dragWidth ?? (collapsed ? 0 : sidebarWidth) }}
      >
        <div className="flex h-full justify-end overflow-hidden max-md:contents">
          <aside
            data-collapsed={collapsed && !dragging}
            className="md:data-[collapsed=true]:hidden flex h-full md:w-(--expanded-width) shrink-0 flex-col bg-sidebar py-2 max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-40 max-md:w-[min(300px,88vw)] max-md:hidden max-md:data-[open=true]:flex"
            style={{ "--expanded-width": sidebarWidth + "px" } as React.CSSProperties}
            data-open={open}
          >
            <header className="flex h-11 shrink-0 items-center gap-1 px-3.5 [&_a]:flex [&_a]:flex-1 [&_a]:items-center [&_a]:gap-2 [&_a]:text-sm [&_a]:font-[550] [&_svg]:rounded-sm">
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
                onClick={search}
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
              <IconButton
                className="md:hidden"
                ref={dismiss}
                aria-label="Close navigation"
                onClick={close}
              >
                <X size={15} />
              </IconButton>
            </header>
            <nav
              className="flex-1 min-h-0 overflow-auto overscroll-contain px-3 pt-2 pb-6 [scrollbar-width:thin] [&_a]:flex [&_a]:items-center [&_a]:gap-2.5 [&_a]:h-8 max-md:[&_a]:h-10 [&_a]:my-px [&_a]:px-2 [&_a]:rounded-md [&_a]:text-fg-muted [&_a]:font-medium [&_a:hover]:bg-hover [&_a:hover]:text-fg [&_a[aria-current]]:bg-selected [&_a[aria-current]]:text-ink"
              ref={rail}
              data-surface="sidebar"
              aria-label={settings ? "Settings" : consoleName}
            >
              {settings && <h2 className="px-2 mb-3 text-sm font-semibold">Settings</h2>}
              <div className="divide-y divide-hairline">
                {destinations.map(({ name, links }) => (
                  <section key={name} className="py-3 first:pt-0">
                    {((settings && name !== "Workspace") || name === "Favorites") && (
                      <h2 className="px-2 pb-1.5 text-xs font-medium text-fg-muted">{name}</h2>
                    )}
                    {links.map(link)}
                  </section>
                ))}
              </div>
            </nav>
            {!settings && (
              <a
                className="mx-3 mb-2 flex h-7 items-center gap-2 rounded-md px-2 font-medium text-fg-muted hover:bg-hover hover:text-ink max-md:h-10"
                href={href("settings")}
                onClick={close}
              >
                <SettingsIcon size={14} />Settings
              </a>
            )}
            <footer className="mx-3 flex items-center justify-between border-t border-hairline px-1 pt-2">
              <ThemeSwitch className="w-28" />
              {!settings && (
                <a href={href("updates")} onClick={close} className="text-xs text-fg-muted hover:text-ink">Updates</a>
              )}
              <IconButton aria-label="Customize sidebar" onClick={() => setCustomizing(true)}>
                <SlidersHorizontalIcon size={16} />
              </IconButton>
            </footer>
          </aside>
        </div>
        <div
          aria-hidden="true"
          className="absolute inset-y-2 -right-1 z-20 hidden w-2 touch-none cursor-ew-resize select-none justify-center after:w-px hover:after:bg-icon-muted md:flex"
          data-slot="sidebar-edge"
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0) return
            event.preventDefault()
            event.currentTarget.setPointerCapture(event.pointerId)
            const start = collapsed ? 0 : sidebarWidth
            origin.current = event.clientX - start
            setDragWidth(start)
          }}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              setDragWidth(Math.min(sidebarWidth, Math.max(0, event.clientX - origin.current)))
            }
          }}
          onPointerUp={(event) => {
            if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
            setCollapsed(event.clientX - origin.current < sidebarWidth / 2)
            setDragWidth(undefined)
          }}
          onLostPointerCapture={() => setDragWidth(undefined)}
        />
      </div>
      <SidebarPreferences open={customizing} setOpen={setCustomizing} sidebar={sidebar} />
    </>
  )
}
