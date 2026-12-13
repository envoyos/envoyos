/**
 * One navigation tree for the desktop rail and mobile drawer.
 * @stability unstable
 * @since 0.0.1
 */
import { IconButton } from "@envoyos/ui/icon-button"
import {
  ChartAreaIcon,
  ChevronDownIcon,
  CloudIcon,
  CodeXmlIcon,
  FolderIcon,
  LockIcon,
  NetworkIcon,
  Search,
  SettingsIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  StarIcon,
  X
} from "@envoyos/ui/icons"
import { BrandMark } from "@envoyos/ui/logo"
import { ThemeSwitch } from "@envoyos/ui/theme"
import { Tooltip, TooltipContent, TooltipTrigger } from "@envoyos/ui/tooltip"
import { useEffect, useRef, useState } from "react"
import { useSidebar } from "../hooks/useSidebar.ts"

import type { Page, pages } from "../model/pages.ts"
import { SidebarPreferences } from "./SidebarPreferences.tsx"

const sectionIcons = new Map([
  ["Favorites", StarIcon],
  ["Platform", CloudIcon],
  ["Execution", CodeXmlIcon],
  ["Data", FolderIcon],
  ["Intelligence", SparklesIcon],
  ["Connections", NetworkIcon],
  ["Observability", ChartAreaIcon],
  ["Access", LockIcon],
  ["Settings", SettingsIcon]
])

/**
 * Keep the selected item visible when arriving from a deep link.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Navigation(
  { page, href, collapsed, open, close, search, preview }: {
    page: Page
    href: (page: Page) => string
    collapsed: boolean
    open: boolean
    close: () => void
    search: () => void
    preview: boolean
  }
) {
  const sidebar = useSidebar(preview)
  const { favorites, pin, visible, layout, expanded, toggle } = sidebar
  const rail = useRef<HTMLElement>(null)
  const shortcuts = useRef<HTMLElement>(null)
  const [customizing, setCustomizing] = useState(false)
  const pinned = favorites.includes(page)

  useEffect(() => {
    rail.current?.querySelectorAll("a[aria-current]").forEach((el) => el.scrollIntoView({ block: "nearest" }))
    shortcuts.current?.querySelector("a[aria-current],button[data-current=true]")?.scrollIntoView({ block: "nearest" })
  }, [page, collapsed])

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
    const shown = expanded.includes(name)
    const current = entries.some(([key]) => key === page)
    return (
      <section key={name}>
        <h2>
          <button
            type="button"
            aria-expanded={shown}
            onClick={() => toggle(name)}
            data-current={current && !shown}
            className="group flex h-7 w-full items-center gap-1 rounded-md px-2 text-xs font-medium text-fg-muted hover:bg-hover hover:text-fg data-[current=true]:text-ink max-md:h-10"
          >
            {name}
            <ChevronDownIcon
              size={12}
              className="-rotate-90 transition-transform duration-150 group-aria-expanded:rotate-0 motion-reduce:transition-none"
            />
          </button>
        </h2>
        {shown && entries.map(link)}
      </section>
    )
  }

  const destinations = layout.map(({ name, entries }) => ({
    name,
    links: name === "Favorites" ? entries : entries.filter(([key]) => visible.includes(key) && !favorites.includes(key))
  })).filter(({ links }) => links.length)

  return (
    <>
      {collapsed && (
        <aside className="hidden w-14 shrink-0 flex-col items-center py-2 md:flex">
          <a
            className="grid h-11 shrink-0 place-items-center rounded-md focus-ring"
            href={href("overview")}
            aria-label="Console overview"
          >
            <BrandMark size={21} />
          </a>
          <nav
            ref={shortcuts}
            aria-label="Console shortcuts"
            className="min-h-0 w-full flex-1 overflow-auto px-2 [scrollbar-width:none]"
          >
            {destinations.map(({ name, links }) => {
              const GroupIcon = sectionIcons.get(name)
              const shown = !GroupIcon || expanded.includes(name)
              const action = (shown ? "Collapse " : "Expand ") + name
              return (
                <div
                  key={name}
                  role="group"
                  aria-label={name}
                  className="space-y-0.5 border-b border-hairline py-2 last:border-0"
                >
                  {GroupIcon && (
                    <Tooltip>
                      <TooltipTrigger
                        render={
                          <button
                            type="button"
                            aria-expanded={shown}
                            aria-label={action}
                            data-current={!shown && links.some(([key]) => key === page)}
                            onClick={() => toggle(name)}
                          />
                        }
                        className="mx-auto grid size-8 place-items-center rounded-lg text-icon hover:bg-hover hover:text-fg data-[current=true]:bg-selected data-[current=true]:text-ink"
                      >
                        <GroupIcon size={14} />
                      </TooltipTrigger>
                      <TooltipContent side="right">{action}</TooltipContent>
                    </Tooltip>
                  )}
                  {shown && links.map(([key, label, Icon]) => (
                    <Tooltip key={key}>
                      <TooltipTrigger
                        render={
                          <a href={href(key)} aria-label={label} aria-current={page === key ? "page" : undefined} />
                        }
                        className="mx-auto grid size-8 place-items-center rounded-lg text-icon hover:bg-hover hover:text-fg aria-[current]:bg-selected aria-[current]:text-ink"
                      >
                        <Icon size={14} />
                      </TooltipTrigger>
                      <TooltipContent side="right">{label}</TooltipContent>
                    </Tooltip>
                  ))}
                </div>
              )
            })}
          </nav>
          <IconButton
            className="mt-2"
            aria-label="Customize shortcuts"
            onClick={() => setCustomizing(true)}
          >
            <SlidersHorizontalIcon size={16} />
          </IconButton>
        </aside>
      )}
      {open && <button aria-label="Dismiss navigation" className="fixed inset-0 z-30 bg-black/40" onClick={close} />}
      <aside
        data-collapsed={collapsed}
        className="md:data-[collapsed=true]:hidden flex w-[244px] shrink-0 flex-col bg-sidebar py-2 max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-40 max-md:w-[min(300px,88vw)] max-md:hidden max-md:data-[open=true]:flex"
        data-open={open}
      >
        <header className="flex h-11 shrink-0 items-center gap-1 px-3.5 [&_a]:flex [&_a]:flex-1 [&_a]:items-center [&_a]:gap-2 [&_a]:text-sm [&_a]:font-[550] [&_svg]:rounded-sm">
          <a href={href("overview")} onClick={close}>
            <BrandMark size={21} />envoyos
          </a>
          <IconButton
            aria-label="Search Console"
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
            aria-label="Close navigation"
            onClick={close}
          >
            <X size={15} />
          </IconButton>
        </header>
        <nav
          className="flex-1 min-h-0 overflow-auto px-3 pt-2 pb-6 [scrollbar-width:thin] [&_a]:flex [&_a]:items-center [&_a]:gap-2 [&_a]:h-7 max-md:[&_a]:h-10 [&_a]:my-px [&_a]:px-2 [&_a]:rounded-md [&_a]:text-fg-muted [&_a]:font-medium [&_a:hover]:bg-hover [&_a:hover]:text-fg [&_a[aria-current]]:bg-selected [&_a[aria-current]]:text-ink"
          ref={rail}
          data-surface="sidebar"
          aria-label="Console"
        >
          <div className="space-y-4">
            {destinations.map(({ name, links }) =>
              name === "Console" ? <div key={name}>{links.map(link)}</div> : section(name, links)
            )}
          </div>
        </nav>
        <footer className="mx-3 flex items-center justify-between border-t border-hairline px-1 pt-2">
          <ThemeSwitch className="w-28" />
          <span className="text-[11px] text-fg-muted">0.0.1</span>
          <IconButton aria-label="Customize sidebar" onClick={() => setCustomizing(true)}>
            <SlidersHorizontalIcon size={16} />
          </IconButton>
        </footer>
      </aside>
      <SidebarPreferences open={customizing} setOpen={setCustomizing} sidebar={sidebar} />
    </>
  )
}
