/**
 * Model revisions, private routing and owner-authorized credential references.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import { audit } from "@envoyos/identity/Contract"
import { Credentials } from "@envoyos/identity/Credentials"
import { credential } from "@envoyos/integrations/Access"
import { authority, deployment, type Principal } from "@envoyos/integrations/Authority"
import type * as Connections from "@envoyos/protocol/ai/Connections"
import type * as Generation from "@envoyos/protocol/ai/Generation"
import * as Profiles from "@envoyos/protocol/ai/Profiles"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { and, eq, sql } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"

import { AIConfig } from "./AIConfig.ts"
import { reject } from "./Errors.ts"
import { installed, validateRevision } from "./Grants.ts"
import { profiles } from "./Schema.ts"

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
 * Lists the owner's current profile revisions in this deployment, by name, with an empty role list when none is
 * set.
 * @internal
 */
export const currentProfiles = Effect.fnUntraced(function*(db: Transaction | Database["Service"], owner: OwnerId) {
  const environment = yield* deployment
  const rows = yield* db.select().from(profiles).where(and(
    eq(profiles.owner, owner),
    eq(profiles.environment, environment),
    eq(profiles.current, true)
  )).orderBy(profiles.name)

  return rows.map(({ config, revision }) => ({ ...config, roles: config.roles ?? [], revision }))
})

/**
 * Creates a revision only when the submitted previous revision is current.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const configure = Effect.fn("AI.configure")(
  function*(principal: Principal, input: typeof Profiles.Profile.Type) {
    if (!principal.fresh) return yield* reject("Denied")

    const config = yield* Schema.decodeUnknownEffect(Profiles.Profile)(input).pipe(
      Effect.mapError(() => reject("Invalid"))
    )
    const { provider, connection, integration, name, modes } = config

    if (config.maxTokens > config.context || connection && integration || integration && provider !== "anthropic") {
      return yield* reject("Invalid")
    }

    // Search and knowledge indexes store vectors of one declared length.
    if (modes.includes("embedding") && config.dimension === undefined) return yield* reject("Invalid")

    const localOnly = [name, ...config.aliases].some((alias) => alias === "private" || alias === "local") ||
      config.privacy.some((value) => value === "private" || value === "restricted")

    if (provider !== "ollama" && localOnly) {
      return yield* reject("Denied")
    }

    if (provider === "anthropic" && modes.some((mode) => !["text", "structured", "vision", "rerank"].includes(mode))) {
      return yield* reject("Invalid")
    }

    if (provider !== "openai" && modes.some((mode) => mode === "transcription" || mode === "image")) {
      return yield* reject("Invalid")
    }

    const db = yield* Database
    const environment = yield* deployment
    const { owner } = principal

    return yield* db.transaction((tx) => Effect.gen(function*() {
      const lock = JSON.stringify(["ai-profiles", owner, environment])

      yield* tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${lock},0))`)

      const [previous] = yield* tx.select().from(profiles).where(and(
        eq(profiles.owner, owner),
        eq(profiles.environment, environment),
        eq(profiles.name, name),
        eq(profiles.current, true)
      )).for("update")

      if (previous?.revision !== input.revision) return yield* reject("Conflict")
      if (previous?.config.roles && !config.roles) return yield* reject("Conflict")

      yield* validateRevision(tx, principal.apps, config, previous?.config, yield* list(principal))

      if (previous) yield* tx.update(profiles).set({ current: false }).where(eq(profiles.id, previous.id))

      const revision = (previous?.revision ?? 0) + 1
      const now = yield* Clock.currentTimeMillis
      const asPrincipal = authority(tx, principal, now)
      const [stored] = yield* tx.insert(profiles).values({
        owner,
        environment,
        name,
        revision,
        config: { ...config, revision },
        current: true,
        created: now
      }).returning()

      yield* asPrincipal(audit("ai.configure", stored.id))

      return stored.config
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
 * Revoke the old grant and install the new one in a single transaction.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const assign = Effect.fn("AI.assign")(function*(principal: Principal, input: typeof Profiles.Assignment.Type) {
  const { previous, profile, ...grant } = input
  const { app, role } = grant

  if (!principal.fresh || !principal.apps.includes(app)) return yield* reject("Denied")

  const db = yield* Database
  const environment = yield* deployment

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const lock = JSON.stringify(["ai-profiles", principal.owner, environment])

    yield* tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${lock},0))`)

    const items = yield* list(principal)
    const old = items.find((row) => row.roles.some((item) => item.app === app && item.role === role))
    const next = items.find((row) => row.name === profile)

    if ((old?.name ?? null) !== previous) return yield* reject("Conflict")
    if (profile && (!next?.enabled || !Profiles.supports(next, app, role))) return yield* reject("Invalid")

    if (old && old !== next) {
      yield* configure(principal, {
        ...old,
        apps: old.apps.filter((value) => value !== app),
        roles: old.roles.filter((item) => item.app !== app || item.role !== role)
      })
    }

    if (next) {
      yield* configure(principal, {
        ...next,
        apps: next.apps.filter((value) => value !== app),
        roles: [...next.roles.filter((item) => item.app !== app || item.role !== role), grant]
      })
    }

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
