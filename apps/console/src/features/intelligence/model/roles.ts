/**
 * Installed applications describe their own roles and execution requirements.
 * @stability unstable
 * @since 0.0.1
 */
import type { DeclaredRole as Declared } from "@envoyos/api/Intelligence"

import { humanize } from "../../../lib/humanize.ts"

/**
 * A role an installed app declares, with the modes and features its model must support.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type DeclaredRole = typeof Declared.Type

const titles = new Map([["search-embedding", "Search embeddings"]])

/**
 * Name a role for the owner. Console's own workloads have fixed names, and every other role reads from its key.
 * Budgets name a role without its app, so `app` is optional.
 * @internal
 */
export function roleTitle(role: string, app?: string) {
  const title = app === undefined || app === "system" ? titles.get(role) : undefined

  return title ?? humanize(role)
}
