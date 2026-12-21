/**
 * Resolve app-specific model roles and pinned tool choices for the owner.
 * @stability unstable
 * @since 0.0.1
 */
import type { agentApplication } from "@envoyos/api/Agents"
import { grant } from "@envoyos/protocol/Agents"
import { profile } from "@envoyos/protocol/ai/Profiles"
import { Schema } from "effect"
import type { Entry } from "../../../lib/records.ts"

/** @internal */
export type Application = typeof agentApplication.Type

/** @internal */
export type Grant = typeof grant.Type

/** @internal */
export function modelChoices(app: Application, rows: ReadonlyArray<Entry>) {
  const profiles = rows.filter(Schema.is(profile))
  const assigned = profiles.flatMap((item) => item.roles?.filter((role) => role.app === app.id) ?? [])

  return profiles.flatMap((item) => {
    if (!item.enabled || !item.modes.includes("structured")) return []

    const privacy = item.privacy.filter((level) =>
      level !== "restricted" && (level !== "private" || item.provider === "ollama")
    )
    if (!privacy.length) return []

    const roles = (item.roles ?? []).filter((role) =>
      role.app === app.id && (item.provider === "ollama" || role.allowExternal)
    ).map(({ role }) => role)

    if (
      !app.installed && item.apps.includes(app.id) && !item.roles?.some((role) => role.app === app.id) &&
      !assigned.some(({ role }) => role === item.name)
    ) roles.push(item.name)

    return roles.map((id) => ({ id, item, privacy }))
  })
}

/** @internal */
export function toolsFor(app: Application, rows: ReadonlyArray<Entry>) {
  if (!app.tools) return []

  return rows.flatMap((row) => {
    if (row.app !== app.id || !row.active || !Array.isArray(row.operations) || Number(row.expires) <= Date.now()) {
      return []
    }

    return row.operations.flatMap((operation) => {
      const candidate = { binding: row.id, revision: row.revision, target: row.target, operation }

      return Schema.is(grant)(candidate)
        ? [{ grant: candidate, slot: String(row.slot), provider: String(row.provider) }]
        : []
    })
  })
}

/** @internal */
export function sameGrant(a: Grant, b: Grant) {
  return a.binding === b.binding && a.target === b.target && a.revision === b.revision && a.operation === b.operation
}
