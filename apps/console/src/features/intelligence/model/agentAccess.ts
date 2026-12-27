/**
 * Resolve app-specific model roles and pinned tool choices for the owner.
 * @stability unstable
 * @since 0.0.1
 */
import type { AgentApplication } from "@envoyos/api/Agents"
import { Grant } from "@envoyos/protocol/Agents"
import type { Profile } from "@envoyos/protocol/ai/Profiles"
import { Option, Schema } from "effect"

/**
 * An app as the agent screens see it: its roles, tools and install state.
 * @internal
 */
export type Application = typeof AgentApplication.Type

/**
 * A tool grant pinned to one binding revision and operation.
 * @internal
 */
export type Grant = typeof Grant.Type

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

/**
 * The decoded type of `AgentBinding`.
 * @internal
 */
export type AgentBinding = typeof AgentBinding.Type

/**
 * The catalogue fields an agent's policy shows for each grant.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const IntegrationOperation = Schema.Struct({ name: Schema.String, approval: Schema.Boolean })

/**
 * The decoded type of `IntegrationOperation`.
 * @internal
 */
export type IntegrationOperation = typeof IntegrationOperation.Type

const decodeGrant = Schema.decodeUnknownOption(Grant)

/**
 * The model roles an agent of `app` may use, with the privacy levels each profile allows. Agents never receive
 * `restricted` data, and `private` data reaches only a local Ollama model because hosted providers would see it. A
 * role served by a hosted provider must also allow external models.
 * @internal
 */
export function modelChoices(app: Application, profiles: ReadonlyArray<typeof Profile.Type>) {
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

/**
 * A model an agent may use, by the name its definition stores.
 * @internal
 */
export type ModelChoice = ReturnType<typeof modelChoices>[number]

/**
 * The privacy level an agent keeps or gets when it takes this model: `current` when the model allows it, then
 * `internal`, then the first one it allows.
 * @internal
 */
export function defaultPrivacy({ privacy }: ModelChoice, current?: string) {
  return privacy.find((level) => level === current) ?? privacy.find((level) => level === "internal") ?? privacy[0] ?? ""
}

/**
 * The tool grants an agent of `app` may pin: every operation of the app's active bindings. Grants that fail to decode are left out.
 * @internal
 */
export function toolsFor(app: Application, bindings: ReadonlyArray<AgentBinding>) {
  if (!app.tools) return []

  return bindings.flatMap((row) => {
    if (row.app !== app.id || !row.active) return []

    return row.operations.flatMap((operation) =>
      Option.match(
        decodeGrant({ _tag: "connection", binding: row.id, revision: row.revision, target: row.target, operation }),
        {
          onNone: () => [],
          onSome: (candidate) =>
            candidate._tag === "connection" ? [{ grant: candidate, slot: row.slot, provider: row.provider }] : []
        }
      )
    )
  })
}

/**
 * The provided operations an agent of `app` may pin: those the app holds a granted link to, offered to agents.
 * @internal
 */
export function operationsFor(app: Application) {
  return (app.operations ?? []).map(({ title, description, risk, ...grant }) => ({ grant, title, description, risk }))
}

/**
 * Whether two grants name the same binding revision, target and operation, or the same provided operation version.
 * @internal
 */
export function sameGrant(left: typeof Grant.Encoded, right: typeof Grant.Encoded) {
  if (left._tag === "operation" || right._tag === "operation") {
    return left._tag === "operation" && right._tag === "operation" && left.app === right.app &&
      left.operation === right.operation && left.version === right.version
  }

  return left.binding === right.binding && left.target === right.target && left.revision === right.revision &&
    left.operation === right.operation
}

/**
 * A stable key for one grant, for lists.
 * @internal
 */
export function grantKey(grant: typeof Grant.Encoded) {
  return grant._tag === "operation"
    ? grant.app + "/" + grant.operation + "@" + grant.version
    : grant.binding + grant.operation
}

/**
 * The name the agent sees for a grant: a connected-account operation, or a provided one as `<app>.<operation>`.
 * @internal
 */
export function grantName(grant: typeof Grant.Encoded) {
  return grant._tag === "operation" ? grant.app + "." + grant.operation : grant.operation
}
