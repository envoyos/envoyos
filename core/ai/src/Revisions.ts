/**
 * Stored profile revisions: reading the current ones and appending the next.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import { audit } from "@envoyos/identity/Contract"
import { authority, deployment, type Principal } from "@envoyos/integrations/Authority"
import * as Profiles from "@envoyos/protocol/ai/Profiles"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { and, eq, sql } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"

import { reject } from "./Errors.ts"
import { validateRevision } from "./Grants.ts"
import { profiles } from "./Schema.ts"

/**
 * The owner's current revisions exactly as stored, by name. Writes start from these, because a derived grant must never
 * reach a stored revision.
 *
 * @internal
 */
export const stored = Effect.fnUntraced(function*(db: Transaction | Database["Service"], owner: OwnerId) {
  const environment = yield* deployment
  const rows = yield* db.select().from(profiles).where(and(
    eq(profiles.owner, owner),
    eq(profiles.environment, environment),
    eq(profiles.current, true)
  )).orderBy(profiles.name)

  return rows.map(({ config, revision }): typeof Profiles.Profile.Type & { readonly revision: number } => ({
    ...config,
    revision
  }))
})

/**
 * Serializes profile changes of one owner in this deployment and returns the deployment.
 *
 * @internal
 */
export const locked = Effect.fnUntraced(function*(tx: Transaction, principal: Principal) {
  const environment = yield* deployment
  const lock = JSON.stringify(["ai-profiles", principal.owner, environment])

  yield* tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${lock},0))`)

  return environment
})

/**
 * Checks a complete profile and stores it as the next revision. It fails with `Conflict` when `input.revision` is not
 * the current one.
 *
 * @internal
 */
export const save = Effect.fnUntraced(function*(principal: Principal, input: typeof Profiles.Profile.Type) {
  if (!principal.fresh) return yield* reject("Denied")

  const config = yield* Schema.decodeUnknownEffect(Profiles.Profile)(input).pipe(
    Effect.mapError(() => reject("Invalid"))
  )
  const { provider, connection, integration, name, modes, baseUrl } = config

  if (config.maxTokens > config.context || connection && integration || integration && provider !== "anthropic") {
    return yield* reject("Invalid")
  }

  if (baseUrl && !["compatible", "ollama", "cloudflare"].includes(provider)) return yield* reject("Invalid")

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
  const { owner } = principal

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const environment = yield* locked(tx, principal)

    const [previous] = yield* tx.select().from(profiles).where(and(
      eq(profiles.owner, owner),
      eq(profiles.environment, environment),
      eq(profiles.name, name),
      eq(profiles.current, true)
    )).for("update")

    if (previous?.revision !== input.revision) return yield* reject("Conflict")
    if (previous?.config.roles && !config.roles) return yield* reject("Conflict")

    yield* validateRevision(tx, principal.apps, config, previous?.config, yield* stored(tx, owner))

    if (previous) yield* tx.update(profiles).set({ current: false }).where(eq(profiles.id, previous.id))

    const revision = (previous?.revision ?? 0) + 1
    const now = yield* Clock.currentTimeMillis
    const asPrincipal = authority(tx, principal, now)
    const [saved] = yield* tx.insert(profiles).values({
      owner,
      environment,
      name,
      revision,
      config: { ...config, revision },
      current: true,
      created: now
    }).returning()

    yield* asPrincipal(audit("ai.configure", saved.id))

    return saved.config
  }))
})
