/**
 * Installed applications describe their own roles and execution requirements.
 * @stability unstable
 * @since 0.0.1
 */
import { mode } from "@envoyos/protocol/ai/Profiles"
import { Schema } from "effect"

import { humanize } from "../../../lib/records.ts"

/** @internal */
export const declaredRole = Schema.Struct({
  app: Schema.String,
  title: Schema.String,
  role: Schema.String,
  modes: Schema.Array(mode),
  streaming: Schema.Boolean,
  tools: Schema.Boolean
})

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
