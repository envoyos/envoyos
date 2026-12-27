/**
 * Sidebar ordering and saved destinations for the current workspace.
 * @stability unstable
 * @since 0.0.1
 */
import { usePreference } from "@envoyos/react/Access"

import type { Screen } from "../../../providers/ScreenContext.tsx"
import { savedFavorites } from "../model/favorites.ts"
import { defaults, sidebarLayout } from "../model/sidebar.ts"

/**
 * Keep preview preferences separate from the owner’s workspace.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useSidebar(preview: boolean, href: Screen["href"]) {
  const prefix = preview ? "console.demo." : "console."
  const [pins, setPins] = usePreference(prefix + "favorites", "", "json")
  const shortcuts = savedFavorites(pins, href)
  const favorites = shortcuts.map(({ key }) => key)
  const [items, setHidden] = usePreference(prefix + "hidden", "", "list")
  const hidden = items.split(",")
  const visible: ReadonlyArray<string> = defaults.filter((key) => !hidden.includes(key))
  const [order, setOrder] = usePreference(prefix + "sectionOrder", "", "list")
  const [pageOrder, setPageOrder] = usePreference(prefix + "pageOrder", "", "list")
  const [advanced, setAdvanced] = usePreference(prefix + "advanced", "closed")
  const layout = sidebarLayout(order, pageOrder, shortcuts.map(({ key, name, icon }) => [key, name, icon]))

  function save(next: ReadonlyArray<string>) {
    setHidden(defaults.filter((key) => !next.includes(key)).join(","))
  }

  function store(entries: ReadonlyArray<{ key: string; name: string }>) {
    setPins(JSON.stringify(entries.map(({ key, name }) => ({ key, name }))))
  }

  function movePages(group: string, next: Array<string>) {
    if (group === "Favorites") {
      return store(next.flatMap((key) => shortcuts.filter((item) => item.key === key)))
    }

    setPageOrder(
      layout.flatMap(({ name, entries }) =>
        name === "Favorites" ? [] : name === group ? next : entries.map(([key]) => key)
      ).join(",")
    )
  }

  function pin(key: string, name: string) {
    store(favorites.includes(key) ? shortcuts.filter((item) => item.key !== key) : [...shortcuts, { key, name }])
  }

  function reset() {
    setOrder("")
    setPageOrder("")
    setHidden("")
  }

  return {
    favorites,
    shortcuts,
    pin,
    visible,
    save,
    layout,
    movePages,
    setOrder,
    reset,
    advanced: advanced === "open",
    setAdvanced: (open: boolean) => setAdvanced(open ? "open" : "closed")
  }
}
