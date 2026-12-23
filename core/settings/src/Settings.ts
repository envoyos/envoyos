/**
 * Preference resolution: the settings error, the subject a setting belongs to and cached reads of its effective value.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { ReadCache } from "@envoyos/cache/ReadCache"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { CurrentTransaction, Database, type Transaction } from "@envoyos/database/Database"
import { demoAllowed, guestActive } from "@envoyos/identity/access/Invitations"
import { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { vault } from "@envoyos/identity/Schema"
import { Forbidden, Missing, Unauthorized } from "@envoyos/sdk/Errors"
import type { OwnerId, PrincipalId } from "@envoyos/sdk/Identifiers"
import { and, eq, isNull, or } from "drizzle-orm"
import { Effect, Schema } from "effect"

import { type Definition, definitions, preferenceDefinition, type Scope } from "./Definitions.ts"
import { overrides, revisions } from "./Schema.ts"

/**
 * An invalid change, stale revision or unreadable stored override.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class SettingsError extends Schema.TaggedError<SettingsError>()("SettingsError", {
  reason: Schema.Literals(["Invalid", "Conflict", "Corrupt"])
}) {}

const priority = ["device", "application", "owner"] as const

/**
 * Whose setting a read or write resolves. A guest's own Home layout is stored under the guest's ID. Every other
 * setting is the owner's.
 *
 * @internal
 */
export type Subject =
  ({ readonly kind: "owner"; readonly id: OwnerId } | { readonly kind: "guest"; readonly id: PrincipalId }) &
  {
    readonly app: string
    readonly device: string
    readonly definition: Definition
  }

/**
 * Resolves whose setting `key` is for the current actor, and refuses an unknown key, an app outside the request or a
 * guest outside the settings a guest may read.
 *
 * @internal
 */
export const subject = Effect.fnUntraced(function*(app: string, device: string, key: string, evaluation = false) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const { apps } = yield* RequestContext

  const personalHome = app === "system" && key === "ui.home"

  if (!actor) return yield* new Unauthorized()
  if (app !== "system" && !apps.includes(app)) return yield* new Missing()
  if (actor.kind === "guest" && !evaluation && !personalHome) return yield* new Forbidden()

  const definition = definitions.get(key) ?? preferenceDefinition(app, key)

  if (!definition || (definition.application !== "system" && definition.application !== app)) {
    return yield* new SettingsError({ reason: "Invalid" })
  }
  if (app === "system" && !definition.scopes.includes("owner")) return yield* new SettingsError({ reason: "Invalid" })

  if (actor.kind === "guest") {
    if (personalHome) {
      if (!(yield* guestActive(actor.id))) return yield* new Forbidden()

      return { id: actor.id, kind: "guest", app, device, definition } satisfies Subject
    }

    if (definition.kind !== "flag" || !(yield* demoAllowed(actor.id, app))) return yield* new Forbidden()

    const [account] = yield* tx.select({ id: owner.id }).from(owner).where(isNull(owner.bootstrap))
    if (!account) return yield* new Missing()

    return { id: account.id, kind: "owner", app, device, definition } satisfies Subject
  }

  return { id: actor.id, kind: "owner", app, device, definition } satisfies Subject
})

/**
 * The stored target of an override at `scope`: a digest of the app and device, the app, or empty for the owner.
 *
 * @internal
 */
export const target = ({ app, device }: Subject, scope: Scope) => {
  switch (scope) {
    case "device":
      return sha256Base64Url(JSON.stringify([app, device]))
    case "application":
      return app
    case "owner":
      return ""
  }
}

/**
 * Checks that a credential setting references a usable vault entry of the owner.
 *
 * @internal
 */
export const reference = Effect.fnUntraced(function*(subject: Subject, value: unknown) {
  const tx = yield* CurrentTransaction

  if (typeof value !== "string") return yield* new SettingsError({ reason: "Invalid" })
  // Credentials belong to the owner, so a guest's own setting never references one.
  if (subject.kind !== "owner") return yield* new Missing()

  const [row] = yield* tx.select({ id: vault.id }).from(vault).where(and(
    eq(vault.id, value),
    eq(vault.owner, subject.id),
    eq(vault.service, subject.app),
    eq(vault.purpose, "integration"),
    eq(vault.suspended, false)
  )).for("share")
  // A suspended or foreign credential is one the caller cannot use, so it answers like an absent one.
  if (!row) return yield* new Missing()
})

/**
 * Matches the head revision row of the subject's setting.
 *
 * @internal
 */
export const head = ({ id, definition }: Subject) => and(eq(revisions.owner, id), eq(revisions.key, definition.key))

type Override = typeof overrides.$inferSelect

// The stored value in the definition's current shape, or `undefined` when no migration reaches it.
const current = (definition: Definition, record: Override) => {
  if (record.version === definition.version) return record.value
  if (record.version > definition.version || !definition.migrate) return undefined

  return definition.migrate(record.value as Schema.Json, record.version)
}

/**
 * Picks the narrowest eligible override. A record of an earlier version reads through the definition's migration,
 * and one no migration covers reads as absent. A record newer than the head revision, or one that does not decode,
 * is corrupt.
 *
 * @internal
 */
export const effective = Effect.fnUntraced(
  function*(subject: Subject, revision: number, records: ReadonlyArray<Override>) {
    const { definition, app } = subject
    const { key, fallback, schema } = definition

    for (const scope of priority) {
      if (!definition.scopes.includes(scope) || (scope !== "owner" && app === "system")) continue
      const record = records.find((row) => row.scope === scope && row.target === target(subject, scope))

      if (!record) continue
      if (record.revision > revision) return yield* new SettingsError({ reason: "Corrupt" })

      const stored = current(definition, record)

      if (stored === undefined) {
        yield* Effect.logWarning("Setting override is unreadable").pipe(
          Effect.annotateLogs({ key, from: record.version, to: definition.version })
        )

        continue
      }

      const value = yield* Schema.decodeUnknownEffect(schema)(stored).pipe(
        Effect.catch(() => new SettingsError({ reason: "Corrupt" }))
      )

      return { key, revision, value, source: scope }
    }

    return { key, revision, value: fallback, source: "default" as const }
  }
)

/**
 * Loads the effective value in the current transaction. Loading needs only the transaction, so background work
 * without an actor can resolve a value too.
 *
 * @internal
 */
export const load = Effect.fnUntraced(function*(subject: Subject) {
  const tx = yield* CurrentTransaction
  const { id, definition, app } = subject
  const { key } = definition
  const eligible = definition.scopes.filter((scope) => scope === "owner" || app !== "system")
  const rows = yield* tx.select({ revision: revisions.revision, override: overrides }).from(revisions)
    .leftJoin(
      overrides,
      and(
        eq(overrides.owner, id),
        eq(overrides.key, key),
        or(...eligible.map((scope) => and(eq(overrides.scope, scope), eq(overrides.target, target(subject, scope)))))
      )
    ).where(head(subject))

  const records = rows.flatMap((row) => row.override ? [row.override] : [])
  const result = yield* effective(subject, rows[0]?.revision ?? 0, records)

  if (definition.kind === "credential" && result.source !== "default") yield* reference(subject, result.value)

  return result
})

/**
 * Resolves the effective value, source and revision directly in the caller's transaction.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const readUncached = Effect.fn("Settings.readUncached")(
  function*(app: string, device: string, key: string) {
    return yield* load(yield* subject(app, device, key))
  }
)

/**
 * The read cache key of the subject's setting at `revision`. Device-scoped settings add the device target.
 *
 * @internal
 */
export const cacheKey = (subject: Subject, revision: number) => {
  const { id, app, definition } = subject
  const device = definition.scopes.includes("device") ? target(subject, "device") : null

  return {
    operation: "settings",
    app,
    audience: id,
    revision,
    args: [definition.key, device, definition.version]
  } as const
}

/**
 * The schema a cached read must match: this key, this revision and a value of the definition's schema.
 *
 * @internal
 */
export const cachedResult = (definition: Definition, revision: number) =>
  Schema.Struct({
    key: Schema.Literal(definition.key),
    revision: Schema.Literal(revision),
    value: definition.schema,
    source: Schema.Literals(["default", ...priority])
  })

// The read cache can be remote, so the lookup runs after the caller's transaction commits. The revision is read in
// that transaction, and a miss loads in its own short one. A load at a newer revision is not cached under the older
// key: the lookup retries with the revision the load saw.
const cached = Effect.fnUntraced(function*(subject: Subject) {
  const tx = yield* CurrentTransaction
  const { definition } = subject

  if (definition.kind === "credential") return Effect.succeed(yield* load(subject))

  const db = yield* Database
  const cache = yield* ReadCache
  const [row] = yield* tx.select({ revision: revisions.revision }).from(revisions).where(head(subject))
  let revision = row?.revision ?? 0

  const lookup = Effect.suspend(() => {
    const expected = revision

    return cache.read(
      cacheKey(subject, expected),
      cachedResult(definition, expected),
      db.transaction((tx) => load(subject).pipe(Effect.provideService(CurrentTransaction, tx))).pipe(
        Effect.flatMap((value) => {
          if (value.revision === expected) return Effect.succeed(value)

          revision = value.revision
          return Effect.fail(new SettingsError({ reason: "Conflict" }))
        })
      )
    )
  })

  return lookup.pipe(
    Effect.retry({ times: 2, while: (error) => error instanceof SettingsError && error.reason === "Conflict" })
  )
})

/**
 * Checks access and reads the setting's revision in the caller's transaction. Returns the lookup, which may use a
 * remote cache, to run after that transaction commits. Credential references always bypass the cache and are
 * resolved in the transaction.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const read = Effect.fn("Settings.read")(function*(app: string, device: string, key: string) {
  return yield* cached(yield* subject(app, device, key))
})

/**
 * Resolves the owner's effective value with no actor, for background work such as the retention runner. `app` names
 * the application whose application-scope override applies; `"system"` reads only the owner scope. Returns `undefined`
 * before setup creates the owner.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const ownerValue = Effect.fn("Settings.ownerValue")(
  function*(tx: Transaction, key: "retention" | "search.enabled", app = "system") {
    const definition = definitions.get(key)
    if (!definition) return yield* new SettingsError({ reason: "Invalid" })

    const [account] = yield* tx.select({ id: owner.id }).from(owner).where(isNull(owner.bootstrap))
    if (!account) return undefined

    return yield* load({ kind: "owner", id: account.id, app, device: "", definition }).pipe(
      Effect.provideService(CurrentTransaction, tx)
    )
  }
)
