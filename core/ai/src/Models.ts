/**
 * Model revisions, private routing and owner-authorized credential references.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { credential } from "@envoyos/integrations/Access"
import { authority, deployment, type Principal } from "@envoyos/integrations/Authority"
import type * as Connections from "@envoyos/protocol/ai/Connections"
import type * as Generation from "@envoyos/protocol/ai/Generation"
import * as Profiles from "@envoyos/protocol/ai/Profiles"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { Clock, Effect } from "effect"

import { AIConfig } from "./AIConfig.ts"
import { expand, settle, workloads } from "./Defaults.ts"
import { reject } from "./Errors.ts"
import { installed } from "./Grants.ts"
import { locked, save, stored } from "./Revisions.ts"

/**
 * A specific immutable profile revision resolved before dispatch.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Profile = typeof Profiles.Profile.Type & { readonly revision: number }

/**
 * A gateway request on its way through routing, reservation and dispatch. `batch` holds the inputs of one embedding
 * call, already cut to the profile's context, and the vector length the profile declares.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type GatewayRequest = typeof Generation.GenerationRequest.Type & {
  readonly batch?: {
    readonly inputs: ReadonlyArray<string>
    readonly dimension: typeof Profiles.EmbeddingDimension.Type | undefined
  }
}

/**
 * Stores a provider key as a purpose-bound Phase 9 vault reference.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const connect = Effect.fn("AI.connect")(function*(principal: Principal, secret: typeof Connections.Secret.Type) {
  if (!principal.fresh) return yield* reject("Denied")

  const db = yield* Database
  const credentials = yield* Credentials
  const environment = yield* deployment

  const id = yield* db.transaction((tx) => Effect.gen(function*() {
    return yield* authority(tx, principal, yield* Clock.currentTimeMillis)(
      credentials.store("ai", environment + ":" + secret.provider, secret.key)
    )
  }))

  return { id }
})

/**
 * Lists current model profiles visible to the owner in this environment.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const list = Effect.fn("AI.profiles")(function*(principal: Principal) {
  return yield* currentProfiles(yield* Database, principal.owner)
})

/**
 * Lists the owner's current profile revisions in this deployment, by name. `roles` holds the stored assignments and
 * the grants a default profile derives for every installed app.
 * @internal
 */
export const currentProfiles = Effect.fnUntraced(function*(db: Transaction | Database["Service"], owner: OwnerId) {
  const rows = yield* stored(db, owner)

  return rows.some((row) => row.default)
    ? expand(rows, yield* workloads(db))
    : rows.map((row) => ({ ...row, roles: row.roles ?? [] }))
})

/**
 * Creates a revision only when the submitted previous revision is current. A new default takes its tier from the
 * profile that held it.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const configure = Effect.fn("AI.configure")(
  function*(principal: Principal, input: typeof Profiles.Profile.Type) {
    if (!principal.fresh) return yield* reject("Denied")

    const db = yield* Database

    return yield* db.transaction((tx) => Effect.gen(function*() {
      yield* locked(tx, principal)

      const items = yield* currentProfiles(tx, principal.owner)
      const config = settle(input, items.find((item) => item.name === input.name))

      for (const { default: tier, ...holder } of yield* stored(tx, principal.owner)) {
        if (tier && tier === config.default && holder.name !== config.name) yield* save(principal, holder)
      }

      return yield* save(principal, config)
    }))
  }
)

/**
 * Commit the vault entry and profile revisions together. A stale revision rolls back the entire change.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const install = Effect.fn("AI.install")(
  function*(principal: Principal, input: typeof Connections.ModelSetup.Type) {
    if (!principal.fresh) return yield* reject("Denied")

    if (
      input.profiles.some((profile) =>
        profile.provider !== input.secret.provider ||
        profile.connection || profile.integration || !profile.pricing ||
        (!profile.apps.length && !profile.roles?.length)
      )
    ) return yield* reject("Invalid")

    const db = yield* Database

    return yield* db.transaction(() => Effect.gen(function*() {
      const { id } = yield* connect(principal, input.secret)

      return yield* Effect.forEach(
        [...input.profiles].sort((a, b) => a.name.localeCompare(b.name)),
        (profile) => configure(principal, { ...profile, connection: id })
      )
    }))
  }
)

/**
 * Look up one enabled workload. A disabled assignment cannot fall through to another provider.
 *
 * @stability unstable
 * @category routing
 * @since 0.0.1
 */
export function assigned(items: ReadonlyArray<Profile>, app: string, role: string) {
  return items.find((profile) =>
    profile.enabled && profile.roles?.some((item) => item.app === app && item.role === role)
  )
}

/**
 * Revoke the old grant and install the new one in a single transaction. Revoking a role that a default profile would
 * serve again records it as declined.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const assign = Effect.fn("AI.assign")(function*(principal: Principal, input: typeof Profiles.Assignment.Type) {
  const { previous, profile, ...grant } = input
  const { app, role } = grant
  const held = (item: { readonly app: string; readonly role: string }) => item.app === app && item.role === role

  if (!principal.fresh || !principal.apps.includes(app)) return yield* reject("Denied")

  const db = yield* Database

  return yield* db.transaction((tx) => Effect.gen(function*() {
    yield* locked(tx, principal)

    const items = yield* currentProfiles(tx, principal.owner)
    const old = items.find((row) => row.roles.some(held))
    const next = items.find((row) => row.name === profile)

    if ((old?.name ?? null) !== previous) return yield* reject("Conflict")
    if (profile && (!next?.enabled || !Profiles.supports(next, app, role))) return yield* reject("Invalid")

    for (const row of yield* stored(tx, principal.owner)) {
      const assigned = row.roles?.some(held)
      const declined = row.declined?.some(held)
      if (row.name === profile || (!assigned && !declined)) continue

      yield* save(principal, {
        ...row,
        apps: assigned ? row.apps.filter((value) => value !== app) : row.apps,
        ...row.roles && { roles: row.roles.filter((item) => !held(item)) },
        ...row.declined && { declined: row.declined.filter((item) => !held(item)) }
      })
    }

    if (next) {
      const row = (yield* stored(tx, principal.owner)).find((item) => item.name === next.name)
      if (!row) return yield* reject("Conflict")

      yield* save(principal, {
        ...row,
        apps: row.apps.filter((value) => value !== app),
        roles: [...(row.roles ?? []).filter((item) => !held(item)), grant],
        ...row.declined && { declined: row.declined.filter((item) => !held(item)) }
      })

      return input
    }

    // With the assignment gone, a default profile may serve the role again.
    const heir = (yield* currentProfiles(tx, principal.owner)).find((row) => row.roles.some(held))
    const row = (yield* stored(tx, principal.owner)).find((item) => item.name === heir?.name)
    if (row) yield* save(principal, { ...row, declined: [...row.declined ?? [], { app, role }] })

    return input
  }))
})

/**
 * Returns deterministic fallback candidates without relaxing the original privacy policy.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const resolve = Effect.fn("AI.resolve")(
  function*(
    principal: Principal,
    app: string,
    input: typeof Generation.GenerationRequest.Type,
    streaming = false,
    pinnedProfile?: string,
    requireRole = false
  ) {
    if (!principal.apps.includes(app)) return yield* reject("Denied")

    const privacy = input.privacy ?? (input.profile === "private" ? "private" : "internal")
    const mode = input.mode ?? "text"

    if (privacy === "restricted" && !principal.fresh) return yield* reject("Denied")

    if (
      mode !== "structured" && (mode === "vision" || mode === "transcription") !== Boolean(input.media) ||
      input.media && !input.media.mime.startsWith(mode === "transcription" ? "audio/" : "image/") ||
      (mode === "structured" || mode === "rerank") !== Boolean(input.schema) ||
      input.tools?.length && mode !== "text" ||
      streaming && !["text", "structured", "vision", "rerank"].includes(mode)
    ) {
      return yield* reject("Invalid")
    }

    const items = yield* list(principal)
    const config = yield* AIConfig
    const engine = mode === "embedding" ? config.embeddings : "gateway"
    if (engine === "fixtures" && config.fixture === undefined) return yield* reject("Denied")
    const bound = items.find((profile) => profile.roles.some((item) => item.app === app && item.role === input.profile))
    const grant = bound?.roles.find((item) => item.app === app && item.role === input.profile)
    const strict = requireRole || installed(app)

    if (strict && !bound) return yield* reject("Denied")

    const eligible = items.filter((profile) =>
      (engine !== "ollama" || profile.provider === "ollama") && profile.enabled && profile.modes.includes(mode) &&
      profile.privacy.includes(privacy) &&
      (!input.media || mode !== "structured" || profile.modes.includes("vision")) &&
      (!streaming || profile.streaming) && (!input.tools?.length || profile.tools) &&
      (!input.maxTokens || input.maxTokens <= profile.maxTokens) &&
      (privacy !== "private" && privacy !== "restricted" || profile.provider === "ollama")
    )

    if (bound && grant) {
      if (!eligible.includes(bound)) return yield* reject("Denied")
      if (bound.provider !== "ollama" && !grant.allowExternal) return yield* reject("Denied")

      const candidates = [bound]
      const fallback = eligible.find((item) => item.name === grant.fallback)

      if (
        fallback && fallback !== bound &&
        (fallback.provider === bound.provider || grant.allowCrossProvider) &&
        (fallback.provider === "ollama" || grant.allowExternal)
      ) candidates.push(fallback)

      if (!pinnedProfile && input.revision === undefined) return candidates

      const chosen = candidates.find((item) => item.name === (pinnedProfile ?? bound.name))

      if (!chosen || input.revision !== undefined && chosen.revision !== input.revision) return yield* reject("Denied")

      return [chosen]
    }

    const candidates = eligible.filter((profile) =>
      (!pinnedProfile || pinnedProfile === profile.name) &&
      (input.revision === undefined || input.revision === profile.revision) &&
      profile.apps.includes(app) && !profile.roles.some((item) => item.app === app) &&
      (profile.name === input.profile ||
        (input.revision === undefined || pinnedProfile !== undefined) && profile.aliases.includes(input.profile))
    ).sort((left, right) =>
      Number(right.name === input.profile) - Number(left.name === input.profile) ||
      (left.priority ?? 100) - (right.priority ?? 100) || left.name.localeCompare(right.name)
    )

    if (!candidates.length) return yield* reject("Denied")

    // Legacy aliases do not authorize a change of provider.
    return candidates.filter((candidate) => candidate.provider === candidates[0].provider)
  }
)

/**
 * Reads the configured credential without exposing it to application code.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const access = Effect.fnUntraced(function*(principal: Principal, profile: Profile) {
  if (profile.integration) {
    const access = yield* credential(principal, profile.integration)

    if (access.account.provider !== "anthropic" || profile.provider !== "anthropic") return yield* reject("Denied")

    return access.token
  }

  const id = profile.connection

  if (!id) {
    const { fixture } = yield* AIConfig

    if (profile.provider === "ollama" || fixture !== undefined) return undefined

    return yield* reject("Denied")
  }

  const db = yield* Database
  const credentials = yield* Credentials
  const environment = yield* deployment

  return yield* db.transaction((tx) => Effect.gen(function*() {
    return yield* authority(tx, principal, yield* Clock.currentTimeMillis)(
      credentials.use(id, "ai", environment + ":" + profile.provider, Effect.succeed)
    )
  }))
})
