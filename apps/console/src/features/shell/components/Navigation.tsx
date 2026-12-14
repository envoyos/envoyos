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
  CaretRightIcon,
  Search,
  SettingsIcon,
  SlidersHorizontalIcon,
  StarIcon,
  X
} from "@envoyos/ui/icons"
import { ThemeSwitch } from "@envoyos/ui/theme"
import { useEffect, useRef, useState } from "react"
import { useSidebar } from "../hooks/useSidebar.ts"
import { settingsPages } from "../model/sidebar.ts"

import type { Page, pages } from "../model/pages.ts"
import { SidebarPreferences } from "./SidebarPreferences.tsx"

const sidebarWidth = 244

/**
 * Keep the selected item visible when arriving from a deep link.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Navigation(
  { page, href, collapsed, setCollapsed, open, close, search, preview }: {
    page: Page
    href: (page: Page) => string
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
  const sidebar = useSidebar(preview)
  const previous = useRef<Page>("overview")
  const origin = useRef(0)
  const [dragWidth, setDragWidth] = useState<number>()
  const dragging = dragWidth !== undefined
  const { favorites, pin, visible, layout, expanded, toggle } = sidebar
  const rail = useRef<HTMLElement>(null)
  const dismiss = useRef<HTMLButtonElement>(null)
  const [customizing, setCustomizing] = useState(false)
  const pinned = favorites.includes(page)
  const [dismissed, setDismissed] = useState<Page>()

  useEffect(() => setDismissed(undefined), [page])

  useEffect(() => {
    rail.current?.querySelectorAll("a[aria-current]").forEach((el) => el.scrollIntoView({ block: "nearest" }))
    if (!settings) previous.current = page
  }, [page, collapsed, settings, open])

  useEffect(() => {
    if (open) dismiss.current?.focus()
  }, [open])

  function link([key, name, Icon]: typeof pages[number]) {
    return (
      <a key={key} href={href(key)} aria-current={key === page ? "page" : undefined} onClick={close}>
        <Icon size={14} />
        {name}
      </a>
    )
  }

  function section(name: string, entries: typeof pages) {
    if (!entries.length) return null
    const current = entries.some(([key]) => key === page)
    const saved = expanded.includes(name)
    const shown = saved || (current && dismissed !== page)

    function toggleSection() {
      if (current) setDismissed(shown ? page : undefined)
      if (saved || !shown) toggle(name)
    }
    return (
      <section key={name}>
        <h2>
          <button
            type="button"
            aria-expanded={shown}
            onClick={toggleSection}
            data-current={current && !shown}
            className="group flex h-7 w-full items-center gap-1 rounded-md px-2 text-xs font-medium text-fg-muted hover:bg-hover hover:text-ink data-[current=true]:text-ink max-md:h-10"
          >
            {name}
            <CaretRightIcon
              size={12}
              className="transition-transform duration-150 group-aria-expanded:rotate-90 motion-reduce:transition-none"
            />
          </button>
        </h2>
        {shown && entries.map(link)}
      </section>
    )
  }

  const destinations = layout.map(({ name, entries }) => ({
    name,
    links: entries.filter(([key]) =>
      settingsPages.has(key) === settings &&
      (name === "Favorites" || (visible.includes(key) && !favorites.includes(key)))
    )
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
                    href={href(previous.current)}
                    onClick={close}
                    className="min-w-0 text-fg-muted hover:text-ink"
                  >
                    <ArrowLeftIcon className="shrink-0" size={16} />
                    <span className="truncate">{consoleName}</span>
                  </a>
                ) :
                (
                  <a href={href("overview")} className="min-w-0" onClick={close}>
                    <IdentityMark app="console" size={21} fallback={owner?.image} />
                    <span className="truncate">
                      {identity?.customName ? identity.name : owner?.name ?? "Workspace"}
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
                onClick={() => pin(page)}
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
              className="flex-1 min-h-0 overflow-auto overscroll-contain px-3 pt-2 pb-6 [scrollbar-width:thin] [&_a]:flex [&_a]:items-center [&_a]:gap-2 [&_a]:h-7 max-md:[&_a]:h-10 [&_a]:my-px [&_a]:px-2 [&_a]:rounded-md [&_a]:text-fg-muted [&_a]:font-medium [&_a:hover]:bg-hover [&_a:hover]:text-fg [&_a[aria-current]]:bg-selected [&_a[aria-current]]:text-ink"
              ref={rail}
              data-surface="sidebar"
              aria-label={settings ? "Settings" : consoleName}
            >
              {settings && <h2 className="px-2 mb-3 text-sm font-semibold">Settings</h2>}
              <div className="space-y-4">
                {destinations.map(({ name, links }) =>
                  name === "Console" ? <div key={name}>{links.map(link)}</div> : section(name, links)
                )}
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
