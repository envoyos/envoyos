/**
 * Model revisions, private routing and owner-authorized credential references.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { audit } from "@envoyos/identity/Contract"
import { Credentials } from "@envoyos/identity/Credentials"
import { context, deployment, type Principal } from "@envoyos/integrations/Authority"
import { credential } from "@envoyos/integrations/Connections"
import * as AI from "@envoyos/protocol/AI"
import { and, eq, sql } from "drizzle-orm"
import { Config, Effect, Schema } from "effect"

import { reject } from "./Errors.ts"
import { profiles } from "./Schema.ts"

/**
 * A specific immutable profile revision resolved before dispatch.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Profile = typeof AI.profile.Type & { readonly revision: number }

/**
 * Stores a provider key as a purpose-bound Phase 9 vault reference.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const connect = Effect.fn("AI.connect")(function*(principal: Principal, secret: typeof AI.secret.Type) {
  if (!principal.fresh) return yield* reject("Denied")

  const db = yield* Database
  const credentials = yield* Credentials
  const environment = yield* deployment

  const id = yield* db.transaction((tx) => Effect.gen(function*() {
    return yield* credentials.store(
      yield* context(tx, principal),
      "ai",
      environment + ":" + secret.provider,
      secret.key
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
  const db = yield* Database
  const environment = yield* deployment
  const rows = yield* db.select().from(profiles).where(and(
    eq(profiles.owner, principal.owner),
    eq(profiles.environment, environment),
    eq(profiles.current, true)
  )).orderBy(profiles.name)

  return rows.map((row) => {
    const config = row.config
    const roles = [...config.roles ?? []]

    // Translate the original paired installation until the owner changes these grants.
    if (!config.roles) {
      if (config.apps.includes("tide") && ["tide-small", "tide-draft"].includes(config.name)) {
        roles.push({ app: "tide", role: config.name === "tide-draft" ? "drafting" : "classification" })
      }
      if (config.apps.includes("system") && config.aliases.includes("console-filter")) {
        roles.push({ app: "system", role: "console-filter" })
      }
    }

    return { ...config, roles, revision: row.revision }
  })
})

/**
 * Creates a revision only when the submitted previous revision is current.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const configure = Effect.fn("AI.configure")(function*(principal: Principal, input: typeof AI.profile.Type) {
  if (!principal.fresh) return yield* reject("Denied")

  const config = yield* Schema.decodeUnknownEffect(AI.profile)(input).pipe(Effect.mapError(() => reject("Invalid")))
  const { provider, connection, integration, name, modes } = config

  if (
    config.apps.some((app) => !principal.apps.includes(app)) ||
    config.roles?.some((item) => !principal.apps.includes(item.app))
  ) return yield* reject("Denied")

  if (config.maxTokens > config.context || connection && integration || integration && provider !== "anthropic") {
    return yield* reject("Invalid")
  }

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

    if (config.roles?.length) {
      const others = (yield* list(principal)).filter((row) => row.name !== name)
      for (const { app, role } of config.roles) {
        if (!AI.supports(config, app, role)) return yield* reject("Invalid")
        if (others.some((row) => row.roles.some((item) => item.app === app && item.role === role))) {
          return yield* reject("Conflict")
        }
      }
    }

    if (previous) yield* tx.update(profiles).set({ current: false }).where(eq(profiles.id, previous.id))

    const revision = (previous?.revision ?? 0) + 1
    const call = yield* context(tx, principal)
    const [stored] = yield* tx.insert(profiles).values({
      owner,
      environment,
      name,
      revision,
      config: { ...config, revision },
      current: true,
      created: call.now
    }).returning()

    yield* audit(call, "ai.configure", stored.id)

    return stored.config
  }))
})

/**
 * Commit the vault entry and profile revisions together. A stale revision rolls back the entire change.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const install = Effect.fn("AI.install")(function*(principal: Principal, input: typeof AI.installation.Type) {
  if (!principal.fresh) return yield* reject("Denied")

  if (
    input.profiles.some((profile) =>
      profile.provider !== input.secret.provider ||
      profile.connection || profile.integration || !profile.pricing || (!profile.apps.length && !profile.roles?.length)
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
})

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
export const assign = Effect.fn("AI.assign")(function*(principal: Principal, input: typeof AI.assignment.Type) {
  const { app, role, previous, profile } = input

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
    if (profile && (!next?.enabled || !AI.supports(next, app, role))) return yield* reject("Invalid")

    if (old && old !== next) {
      yield* configure(principal, {
        ...old,
        apps: old.apps.filter((value) => value !== app),
        roles: old.roles.filter((item) => item.app !== app || item.role !== role)
      })
    }

    if (next && old !== next) {
      yield* configure(principal, {
        ...next,
        apps: next.apps.filter((value) => value !== app),
        roles: [...next.roles, { app, role }]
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
    input: typeof AI.request.Type,
    streaming = false,
    pinnedProfile?: string
  ) {
    if (!principal.apps.includes(app)) return yield* reject("Denied")

    const privacy = input.privacy ?? (input.profile === "private" ? "private" : "internal")
    const mode = input.mode ?? "text"

    if (privacy === "restricted" && !principal.fresh) return yield* reject("Denied")

    if (
      (mode === "vision" || mode === "transcription") !== Boolean(input.media) ||
      input.media && !input.media.mime.startsWith(mode === "vision" ? "image/" : "audio/") ||
      (mode === "structured" || mode === "rerank") !== Boolean(input.schema) ||
      input.tools?.length && mode !== "text" ||
      streaming && !["text", "structured", "vision", "rerank"].includes(mode)
    ) {
      return yield* reject("Invalid")
    }

    const items = yield* list(principal)
    const engine = mode === "embedding"
      ? yield* Config.Literals(["gateway", "ollama", "fixtures"], "ENVOYOS_EMBEDDINGS_PROVIDER").pipe(
        Config.withDefault("gateway")
      )
      : "gateway"
    if (
      engine === "fixtures" &&
      (!(yield* Config.Boolean("ENVOYOS_FIXTURES").pipe(Config.withDefault(false))) ||
        !(yield* Config.String("ENVOYOS_AI_FIXTURE_ORIGIN").pipe(Config.withDefault(""))))
    ) return yield* reject("Denied")
    const bound = items.find((profile) => profile.roles.some((item) => item.app === app && item.role === input.profile))
    const candidates = items.filter((profile) =>
      (engine !== "ollama" || profile.provider === "ollama") && profile.enabled && profile.modes.includes(mode) &&
      profile.privacy.includes(privacy) &&
      (!streaming || profile.streaming) && (!input.tools?.length || profile.tools) &&
      (!input.maxTokens || input.maxTokens <= profile.maxTokens) &&
      (!pinnedProfile || pinnedProfile === profile.name) &&
      (input.revision === undefined || input.revision === profile.revision) &&
      (bound ? profile === bound : profile.apps.includes(app) && !profile.roles.some((item) => item.app === app) &&
        (profile.name === input.profile ||
          (input.revision === undefined || pinnedProfile !== undefined) && profile.aliases.includes(input.profile))) &&
      (privacy !== "private" && privacy !== "restricted" || profile.provider === "ollama")
    )

    if (!candidates.length) return yield* reject("Denied")

    return candidates.sort((left, right) =>
      Number(right.name === input.profile) - Number(left.name === input.profile) ||
      (left.priority ?? 100) - (right.priority ?? 100) || left.name.localeCompare(right.name)
    )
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
    const fixtures = yield* Config.Boolean("ENVOYOS_FIXTURES").pipe(Config.withDefault(false))
    const fixture = yield* Config.String("ENVOYOS_AI_FIXTURE_ORIGIN").pipe(Config.withDefault(""))

    if (profile.provider === "ollama" || fixtures && fixture) return undefined

    return yield* reject("Denied")
  }

  const db = yield* Database
  const credentials = yield* Credentials
  const environment = yield* deployment

  return yield* db.transaction((tx) => Effect.gen(function*() {
    return yield* credentials.use(
      yield* context(tx, principal),
      id,
      "ai",
      environment + ":" + profile.provider,
      Effect.succeed
    )
  }))
})
