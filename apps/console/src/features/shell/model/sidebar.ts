/**
 * Sidebar destinations and the pages they represent.
 * @stability unstable
 * @since 0.0.1
 */
import * as Icons from "@envoyos/ui/icons"

import { groups, type Page, pages } from "./pages.ts"

type Destination = readonly [string, string, Icons.SystemIcon]

/** @internal */
export function sectionOf(page: Page) {
  return groups.find(([, items]) => items.some(([key]) => key === page))!
}

/** @internal */
export function pageInfo(page: Page) {
  return pages.find(([key]) => key === page)!
}

/** @internal */
export const workspaceLinks = [
  ["settings", "General", Icons.SettingsIcon],
  ["appearance", "Appearance", Icons.PaletteIcon],
  ["domains", "Domains", Icons.GlobeIcon],
  pageInfo("notifications")
] as const

/** @internal */
export const settingsLinks = [
  ["Workspace", workspaceLinks],
  ["Access", sectionOf("guests")[1]],
  ["System", [pageInfo("services"), pageInfo("updates"), pageInfo("audit")]]
] as const

/** @internal */
export const settingsPages = new Set<string>(settingsLinks.flatMap(([, links]) => links.map(([key]) => key)))

const main = [
  pageInfo("applications"),
  pageInfo("automations"),
  ["usage", "Intelligence", Icons.SparklesIcon],
  ["database", "Data", Icons.DatabaseIcon],
  ["accounts", "Connections", Icons.PlugIcon],
  ["logs", "Observability", Icons.ChartSplineIcon]
] as const

/** @internal */
export function parentOf(page: Page) {
  const [section] = sectionOf(page)
  if (section === "Inbox") return pageInfo("inbox")
  return main.find(([, name]) => name === section) ?? pageInfo(page)
}

/** @internal */
export function workspaceArea(page: Page, params: URLSearchParams) {
  if (page !== "settings") return page
  const area = params.get("area")
  if (area === "delivery") return "notifications"
  return area === "appearance" || area === "domains" ? area : page
}

/** @internal */
export function destination(key: string, href: (page: Page) => string) {
  if (key === "appearance" || key === "domains") return href("settings") + "&area=" + key
  return href(pages.find(([id]) => id === key)![0])
}

const primary = [pageInfo("overview"), pageInfo("inbox"), pageInfo("activity")]

/** @internal */
export const defaults = [...primary, ...main].map(([key]) => key)

/** @internal */
export function sidebarLayout(sections: string, items: string, favorites: ReadonlyArray<Destination>) {
  const order = sections.split(",")
  const ids = items.split(",")
  const rank = (keys: Array<string>, id: string) => keys.includes(id) ? keys.indexOf(id) : keys.length
  const layout: Array<{ name: string; entries: Array<Destination> }> = [
    { name: "Console", entries: primary.slice() },
    { name: "Tools", entries: main.slice() }
  ]
  for (const group of layout) {
    group.entries.sort(([a], [b]) => rank(ids, a) - rank(ids, b))
  }
  if (favorites.length) layout.push({ name: "Favorites", entries: [...favorites] })
  return layout.sort((a, b) => rank(order, a.name) - rank(order, b.name))
}
