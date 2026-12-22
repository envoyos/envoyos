/**
 * Every Console page for the panel's Go to list and the route test: one entry per page definition, grouped by
 * navigation section, plus each record page the world has a record for and the pages to review as another session.
 *
 * Each domain keeps its own block in `records` and `hints`. Add a record page by giving its page key a builder.
 * @stability unstable
 * @since 0.0.1
 */
import type { Page as PreviewPage, PageList } from "@envoyos/preview/Pages"

import { groups, type Page, pageDefinitions } from "../../features/shell/model/pages.ts"
import type { World } from "../world/World.ts"

const pathOf = (page: Page) => pageDefinitions[page].path ?? "/" + page

// The record pages of each page key, built from the world so they always open a record that exists.
const records: Partial<Record<Page, (world: World) => ReadonlyArray<PreviewPage>>> = {
  // Domain A: platform, settings and overview
  applications: (world) =>
    world.platform.installed.slice(0, 1).flatMap((app) =>
      ["", "/deployments", "/intelligence", "/resources", "/settings"].map((tab) => ({
        label: app.name + (tab ? ": " + tab.slice(1) : ""),
        path: "/applications/" + app.slug + tab
      }))
    ),
  machines: (world) =>
    world.platform.machines.slice(0, 1).map((machine) => ({ label: machine.label, path: "/machines/" + machine.id }))

  // Domain B: execution, activity, access and data

  // Domain C: observability, intelligence and connections
}

// The state each page is best reviewed in, and where the panel sets it.
const hints: Partial<Record<Page, string>> = {
  // Domain A: platform, settings and overview
  overview: "Fresh install shows the setup checklist. Typical household shows every card.",
  applications: "Typical household lists Tide and four workers. Heavy lists 30.",
  machines: "Typical household has one online and one offline machine. Platform pairs, drains and revokes them.",
  settings: "Platform moves the domain through each stage and arms the fresh sign-in failure.",
  notifications: "Settings sets the Telegram link and makes verification codes wrong.",
  updates: "Platform sets the release and arms the update failure. Typical household has a Drive update waiting."

  // Domain B: execution, activity, access and data

  // Domain C: observability, intelligence and connections
}

/**
 * Every page, by section, then the session checks.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const pages: PageList<World> = (world) => [
  ...groups.flatMap(([section, entries]) =>
    entries.length === 0 ? [] : [{
      title: section,
      pages: entries.flatMap(([page, label]) => [
        { label, path: pathOf(page), hint: hints[page] },
        ...records[page]?.(world) ?? []
      ])
    }]
  ),
  {
    title: "Sessions",
    pages: [
      { label: "Overview as a guest", path: "/", session: "guest", hint: "A guest is refused the owner's pages." },
      { label: "Overview signed out", path: "/", session: "signedOut", hint: "Shows the sign-in screen." },
      { label: "Overview after the session expired", path: "/", session: "expired" }
    ]
  }
]
