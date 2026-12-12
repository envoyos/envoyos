/**
 * One navigation tree for the desktop rail and mobile drawer.
 * @stability unstable
 * @since 0.0.1
 */
import { usePreference } from "@envoyos/react/Access"
import {
  ArrowLeftIcon,
  ChevronDownIcon,
  Search,
  SettingsIcon,
  SlidersHorizontalIcon,
  StarIcon,
  X
} from "@envoyos/ui/icons"
import { BrandMark } from "@envoyos/ui/logo"
import { ThemeSwitch } from "@envoyos/ui/theme"
import { useEffect, useRef } from "react"

import { groups, inSettings, type Page, pages, settingsGroups } from "../model/pages.ts"
import { defaults, SidebarPreferences } from "./SidebarPreferences.tsx"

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
  const [pins, setPins] = usePreference(preview ? "console.demo.pins" : "console.pins", "")
  const favorites = pins.split(",").filter(Boolean)
  const rail = useRef<HTMLElement>(null)
  const [items, save] = usePreference(preview ? "console.demo.sidebar" : "console.sidebar", defaults.join(","))
  const visible = items.split(",").filter(Boolean)
  const preferences = useRef<HTMLDialogElement>(null)
  const settings = inSettings(page)
  const lastPage = useRef<Page>("overview")
  const pinned = favorites.includes(page)

  useEffect(() => {
    if (!inSettings(page)) lastPage.current = page
    rail.current?.querySelectorAll("a[aria-current]").forEach((el) => el.scrollIntoView({ block: "nearest" }))
  }, [page])

  function link([key, name, Icon]: typeof pages[number]) {
    return (
      <a key={key} href={href(key)} aria-current={key === page ? "page" : undefined} onClick={close}>
        <Icon size={16} />
        {settings && key === "settings" ? "Delivery rules" : name}
      </a>
    )
  }

  return (
    <>
      {open && <button aria-label="Dismiss navigation" className="fixed inset-0 z-30 bg-black/40" onClick={close} />}
      <aside
        data-collapsed={collapsed}
        className="md:data-[collapsed=true]:hidden flex w-[244px] shrink-0 flex-col bg-sidebar py-2 max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-40 max-md:w-[min(300px,88vw)] max-md:hidden max-md:data-[open=true]:flex"
        data-open={open}
      >
        <header className="flex h-11 shrink-0 items-center gap-1 px-3.5 [&_a]:flex [&_a]:flex-1 [&_a]:items-center [&_a]:gap-2 [&_a]:text-sm [&_a]:font-[550] [&_svg]:rounded-sm">
          {settings ?
            (
              <a href={href(lastPage.current)} onClick={close}>
                <ArrowLeftIcon size={16} />Back to Console
              </a>
            ) :
            (
              <a href={href("overview")} onClick={close}>
                <BrandMark size={21} />envoyos
              </a>
            )}
          <button
            className="grid size-7 place-items-center rounded-[7px] text-fg-muted hover:bg-hover hover:text-ink"
            aria-label="Search Console"
            title="Search Console (⌘ K)"
            onClick={search}
          >
            <Search size={16} />
          </button>
          <button
            className="grid size-7 place-items-center rounded-[7px] text-fg-muted hover:bg-hover hover:text-ink"
            aria-label={pinned ? "Unpin page" : "Pin page"}
            aria-pressed={pinned}
            onClick={() => setPins((pinned ? favorites.filter((id) => id !== page) : [...favorites, page]).join(","))}
          >
            <StarIcon size={15} fill={pinned ? "currentColor" : "none"} />
          </button>
          <button
            className="grid size-7 place-items-center rounded-[7px] text-fg-muted hover:bg-hover hover:text-ink md:hidden"
            aria-label="Close navigation"
            onClick={close}
          >
            <X size={15} />
          </button>
        </header>
        <nav
          className="flex-1 min-h-0 overflow-auto px-3 pt-2 pb-6 [scrollbar-width:thin] [&_a]:flex [&_a]:items-center [&_a]:gap-2 [&_a]:h-7 max-md:[&_a]:h-10 [&_a]:my-px [&_a]:px-2 [&_a]:rounded-md [&_a]:text-fg-muted [&_a]:font-medium [&_a:hover]:bg-hover [&_a:hover]:text-fg [&_a[aria-current]]:bg-selected [&_a[aria-current]]:text-ink"
          ref={rail}
          aria-label={settings ? "Settings" : "Console"}
        >
          {settings ?
            settingsGroups.map(([name, keys]) => (
              <section key={name}>
                <h2 className="mt-3 mb-1 px-2 text-xs text-fg-muted">{name}</h2>
                {keys.map((key) => link(pages.find(([id]) => id === key)!))}
              </section>
            )) :
            (
              <>
                {groups[0][1].filter(([id]) => visible.includes(id) && !favorites.includes(id)).map(link)}
                {favorites.length > 0 && (
                  <section>
                    <h2 className="mt-5 mb-1 px-2 text-xs text-fg-muted">Favorites</h2>
                    {pages.filter(([id]) => favorites.includes(id)).map(link)}
                  </section>
                )}
                <h2 className="mt-5 mb-1 px-2 text-xs text-fg-muted">Workspace</h2>
                {groups.slice(1).flatMap(([, entries]) =>
                  entries.filter(([key]) => key !== "settings" && visible.includes(key) && !favorites.includes(key))
                    .map(link)
                )}
                <details className="group">
                  <summary className="flex h-7 cursor-pointer list-none items-center gap-2 rounded-md px-2 text-fg-muted hover:bg-hover max-md:h-10">
                    <ChevronDownIcon size={16} className="-rotate-90 group-open:rotate-0" />More
                  </summary>
                  {groups.map(([name, entries]) => {
                    const hidden = entries.filter(([key]) =>
                      !inSettings(key) && !visible.includes(key) && !favorites.includes(key)
                    )
                    return hidden.length
                      ? (
                        <section key={name}>
                          <h3 className="mt-3 mb-1 px-2 text-xs text-fg-muted">{name}</h3>
                          {hidden.map(link)}
                        </section>
                      )
                      : null
                  })}
                </details>
              </>
            )}
        </nav>
        {!settings && (
          <div className="mx-3 flex items-center gap-1 border-t border-hairline pt-2 pb-1 text-fg-muted">
            <a
              className="flex flex-1 items-center gap-2 rounded-md px-2 py-1.5 hover:bg-hover hover:text-fg"
              href={href("settings")}
              onClick={close}
            >
              <SettingsIcon size={16} />Settings
            </a>
            <button
              className="grid size-8 place-items-center rounded-md hover:bg-hover hover:text-fg"
              title="Customize sidebar"
              aria-label="Customize sidebar"
              onClick={() => preferences.current?.showModal()}
            >
              <SlidersHorizontalIcon size={16} />
            </button>
          </div>
        )}
        <footer className="flex items-center justify-between px-4 pt-2 text-[11px] text-fg-muted">
          <ThemeSwitch className="w-28" />
          <span>0.0.1</span>
        </footer>
      </aside>
      <SidebarPreferences dialog={preferences} visible={visible} save={save} />
    </>
  )
}
