import { groups, pages } from "./pages.ts"

export const settingsGroups = ["Data", "Connections", "Access", "Settings"]
export const settingsPages = new Set<string>(
  groups.flatMap(([name, items]) => settingsGroups.includes(name) ? items.map(([key]) => key) : [])
)

export const defaults = pages.map(([key]) => key)

/** Ignore retired keys and append new destinations in registry order. */
function ordered<T>(entries: ReadonlyArray<T>, keys: ReadonlyArray<string>, identify: (entry: T) => string) {
  const positions = new Map(keys.map((key, index) => [key, index]))
  const rank = (item: T) => positions.get(identify(item)) ?? keys.length
  return [...entries].sort((a, b) => rank(a) - rank(b))
}

/**
 * @stability unstable
 * @since 0.0.1
 */
export function sidebarLayout(sections: string, items: string, favorites: ReadonlyArray<string>) {
  const ids = items.split(",")
  const layout = groups.map(([name, entries]) => ({
    name: String(name),
    entries: ordered<typeof pages[number]>(entries, ids, ([key]) => key)
  }))
  const pinned = pages.filter(([key]) => favorites.includes(key))
  if (pinned.length) layout.unshift({ name: "Favorites", entries: ordered(pinned, favorites, ([key]) => key) })
  return ordered(layout, sections.split(","), (group) => group.name)
}
