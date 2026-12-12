/**
 * One navigation tree for the desktop rail and mobile drawer.
 * @stability unstable
 * @since 0.0.1
 */
import { usePreference } from "@envoyos/react/Access"
import { ChevronDownIcon, Search, StarIcon, X } from "@envoyos/ui/icons"
import { BrandMark } from "@envoyos/ui/logo"
import { ThemeSwitch } from "@envoyos/ui/theme"
import { useEffect, useRef } from "react"

import { groups, type Page, pages } from "../model/pages.ts"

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
  const pinned = favorites.includes(page)

  useEffect(() => {
    rail.current?.querySelectorAll("a[aria-current]").forEach((el) => el.scrollIntoView({ block: "nearest" }))
  }, [page])

  function link([key, name, Icon]: typeof pages[number]) {
    return (
      <a key={key} href={href(key)} aria-current={key === page ? "page" : undefined} onClick={close}>
        <Icon size={16} />
        {name}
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
          <a href={href("overview")}>
            <BrandMark size={21} />envoyos
          </a>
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
          aria-label="Console"
        >
          {groups.map(([name, items], i) =>
            i === 0
              ? (
                <div key={name}>
                  {items.map(link)}
                  {favorites.length > 0 && (
                    <details open>
                      <summary className="flex items-center gap-1 mt-4 mb-0.5 px-2 h-7 text-xs font-medium text-fg-muted list-none hover:text-fg [&_svg]:size-3 [details:not([open])_&>svg]:-rotate-90">
                        Favorites <ChevronDownIcon />
                      </summary>
                      {pages.filter(([id]) => favorites.includes(id)).map(link)}
                    </details>
                  )}
                </div>
              )
              : (
                <details key={name} open>
                  <summary className="flex items-center gap-1 mt-4 mb-0.5 px-2 h-7 text-xs font-medium text-fg-muted list-none hover:text-fg [&_svg]:size-3 [details:not([open])_&>svg]:-rotate-90">
                    {name}
                    <ChevronDownIcon />
                  </summary>
                  {items.map(link)}
                </details>
              )
          )}
        </nav>
        <footer className="flex items-center justify-between px-4 pt-2 text-[11px] text-fg-muted">
          <ThemeSwitch className="w-28" />
          <span>0.0.1</span>
        </footer>
      </aside>
    </>
  )
}
