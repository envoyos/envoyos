/**
 * Resolve app-specific model roles and pinned tool choices for the owner.
 * @stability unstable
 * @since 0.0.1
 */
import type { agentApplication } from "@envoyos/api/Agents"
import { grant } from "@envoyos/protocol/Agents"
import type { profile } from "@envoyos/protocol/ai/Profiles"
import { Option, Schema } from "effect"

/** @internal */
export type Application = typeof agentApplication.Type

/** @internal */
export type Grant = typeof grant.Type

/**
 * The binding fields an agent's tool choice needs.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AgentBinding = Schema.Struct({
  id: Schema.String,
  app: Schema.String,
  slot: Schema.String,
  provider: Schema.String,
  target: Schema.String,
  revision: Schema.Int,
  active: Schema.Boolean,
  operations: Schema.Array(Schema.String)
})

/** @internal */
export type AgentBinding = typeof AgentBinding.Type

/**
 * The catalogue fields an agent's policy shows for each grant.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const IntegrationOperation = Schema.Struct({ name: Schema.String, approval: Schema.Boolean })

/** @internal */
export type IntegrationOperation = typeof IntegrationOperation.Type

const decodeGrant = Schema.decodeUnknownOption(grant)

/** @internal */
export function modelChoices(app: Application, profiles: ReadonlyArray<typeof profile.Type>) {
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
export function toolsFor(app: Application, bindings: ReadonlyArray<AgentBinding>) {
  if (!app.tools) return []

  return bindings.flatMap((row) => {
    if (row.app !== app.id || !row.active) return []

    return row.operations.flatMap((operation) =>
      Option.match(decodeGrant({ binding: row.id, revision: row.revision, target: row.target, operation }), {
        onNone: () => [],
        onSome: (candidate) => [{ grant: candidate, slot: row.slot, provider: row.provider }]
      })
    )
  })
}

/** @internal */
export function sameGrant(a: typeof grant.Encoded, b: typeof grant.Encoded) {
  return a.binding === b.binding && a.target === b.target && a.revision === b.revision && a.operation === b.operation
}
