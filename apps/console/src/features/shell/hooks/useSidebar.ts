import { usePreference } from "@envoyos/react/Access"
import { defaults, settingsGroups, sidebarLayout } from "../model/sidebar.ts"

/**
 * Keep preview preferences separate from the owner’s workspace.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useSidebar(preview: boolean) {
  const [pins, setPins] = usePreference(preview ? "console.demo.pins" : "console.pins", "", "list")
  const favorites = pins.split(",").filter(Boolean)
  // Store exclusions so newly registered pages appear without resetting preferences.
  const [items, setHidden] = usePreference(preview ? "console.demo.hidden" : "console.hidden", "", "list")
  const hidden = items.split(",")
  const visible = defaults.filter((key) => !hidden.includes(key))

  function save(next: ReadonlyArray<string>) {
    setHidden(defaults.filter((key) => !next.includes(key)).join(","))
  }

  const prefix = preview ? "console.demo." : "console."
  const [sections, setSections] = usePreference(prefix + "sections", settingsGroups.join(","), "list")
  const expanded = sections.split(",").filter(Boolean)

  function toggle(section: string) {
    setSections(
      (expanded.includes(section) ? expanded.filter((name) => name !== section) : [...expanded, section]).join(",")
    )
  }

  const [order, setOrder] = usePreference(prefix + "sectionOrder", "", "list")
  const [pageOrder, setPageOrder] = usePreference(prefix + "pageOrder", "", "list")
  const layout = sidebarLayout(order, pageOrder, favorites)

  function movePages(group: string, next: Array<string>) {
    if (group === "Favorites") return setPins(next.join(","))
    setPageOrder(
      layout.flatMap(({ name, entries }) =>
        name === "Favorites" ? [] : name === group ? next : entries.map(([key]) => key)
      ).join(",")
    )
  }

  function pin(key: string) {
    setPins((favorites.includes(key) ? favorites.filter((id) => id !== key) : [...favorites, key]).join(","))
  }

  function reset() {
    setOrder("")
    setPageOrder("")
    setHidden("")
    setSections(settingsGroups.join(","))
  }

  return { favorites, pin, visible, save, expanded, toggle, layout, movePages, setOrder, reset }
}
