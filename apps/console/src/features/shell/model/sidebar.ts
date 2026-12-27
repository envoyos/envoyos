/**
 * Sidebar destinations and the pages they represent.
 * @stability unstable
 * @since 0.0.1
 */
import * as Icons from "@envoyos/ui/icons"

import { groups, type Page, pageDefinitions, pages } from "./pages.ts"

type Destination = readonly [string, string, Icons.SystemIcon]

/**
 * The navigation section a page belongs to, with the section's pages.
 * @internal
 */
export function sectionOf(page: Page) {
  const group = groups.find(([section]) => section === pageDefinitions[page].section)
  // `groups` holds one entry for every section a page definition names.
  if (!group) throw new Error("No navigation section for page " + page)

  return group
}

/**
 * A page's key, label and icon.
 * @internal
 */
export function pageInfo(page: Page) {
  const { label, icon } = pageDefinitions[page]

  return [page, label, icon] as const
}

/**
 * The links of the workspace settings group.
 * @internal
 */
export const workspaceLinks = [
  ["settings", "General", Icons.SettingsIcon],
  ["domains", "Domains", Icons.GlobeIcon],
  pageInfo("notifications")
] as const

/**
 * The settings navigation, by group.
 * @internal
 */
export const settingsLinks = [
  ["Workspace", workspaceLinks],
  ["Access", sectionOf("guests")[1]],
  ["System", [pageInfo("services"), pageInfo("updates"), pageInfo("audit")]]
] as const

/**
 * Every page the settings navigation lists.
 * @internal
 */
export const settingsPages = new Set<string>(settingsLinks.flatMap(([, links]) => links.map(([key]) => key)))

const main = [
  pageInfo("applications"),
  ["usage", "AI", Icons.SparklesIcon],
  ["accounts", "Connections", Icons.PlugIcon],
  ["storage", "Files and backups", Icons.FolderIcon]
] as const

// How the server works inside. Day to day nobody needs these, so the sidebar folds them away.
const advanced = [
  pageInfo("automations"),
  ["logs", "Monitoring", Icons.ChartSplineIcon],
  ["database", "Database", Icons.DatabaseIcon],
  ["infrastructure", "Server", Icons.ServerIcon]
] as const

/**
 * The sidebar destination that leads to a page: its section's entry, or the page itself.
 * @internal
 */
export function parentOf(page: Page) {
  const [section] = sectionOf(page)
  if (section === "Inbox") return pageInfo("inbox")

  return [...main, ...advanced].find(([, name]) => name === section) ?? pageInfo(page)
}

/**
 * The settings area a URL opens, or the page itself outside settings.
 * @internal
 */
export function workspaceArea(page: Page, params: URLSearchParams) {
  if (page !== "settings") return page

  const area = params.get("area")
  if (area === "delivery") return "notifications"

  return area === "domains" ? area : page
}

/**
 * The link of a sidebar entry. Domains is a settings area rather than a page of its own.
 * @internal
 */
export function destination(key: string, href: (page: Page) => string) {
  if (key === "domains") return href("settings") + "&area=" + key

  const entry = pages.find(([id]) => id === key)
  // Sidebar entries come from `workspaceLinks`, `main`, `advanced` and `primary`, which name pages or `domains`.
  if (!entry) throw new Error("No page for sidebar entry " + key)

  return href(entry[0])
}

const primary = [pageInfo("overview"), pageInfo("inbox"), pageInfo("activity")]

/**
 * The default sidebar order.
 * @internal
 */
export const defaults = [...primary, ...main, ...advanced].map(([key]) => key)

/**
 * The sidebar groups in the saved section and item order, with favorites last unless the order places them.
 * @internal
 */
export function sidebarLayout(sections: string, items: string, favorites: ReadonlyArray<Destination>) {
  const order = sections.split(",")
  const ids = items.split(",")
  const rank = (keys: Array<string>, id: string) => keys.includes(id) ? keys.indexOf(id) : keys.length
  const layout: Array<{ name: string; entries: Array<Destination> }> = [
    { name: "Console", entries: primary.slice() },
    { name: "Tools", entries: main.slice() },
    { name: "Advanced", entries: advanced.slice() }
  ]

  for (const group of layout) {
    group.entries.sort(([left], [right]) => rank(ids, left) - rank(ids, right))
  }
  if (favorites.length) layout.push({ name: "Favorites", entries: [...favorites] })

  return layout.sort((left, right) => rank(order, left.name) - rank(order, right.name))
}
