/**
 * Preference resolution, optimistic writes and feature flag evaluation.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { ReadCache } from "@envoyos/cache/ReadCache"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { CurrentTransaction, Database, type Transaction } from "@envoyos/database/Database"
import { blockedCapabilities } from "@envoyos/database/schema/Workloads"
import { publish } from "@envoyos/events/Outbox"
import { demoAllowed, guestActive } from "@envoyos/identity/access/Invitations"
import { audit, CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { vault } from "@envoyos/identity/Schema"
import { Forbidden, Missing, Unauthorized } from "@envoyos/sdk/Errors"
import type { OwnerId, PrincipalId } from "@envoyos/sdk/Identifiers"
import { and, eq, inArray, isNull, or } from "drizzle-orm"
import { Effect, Schema } from "effect"

import { type Definition, definitions, preferenceDefinition, type Scope, scopes } from "./Definitions.ts"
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

// A guest's own Home layout is stored under the guest's ID. Every other setting is the owner's.
type Subject =
  ({ readonly kind: "owner"; readonly id: OwnerId } | { readonly kind: "guest"; readonly id: PrincipalId }) &
  {
    readonly app: string
    readonly device: string
    readonly definition: Definition
  }

const subject = Effect.fnUntraced(function*(app: string, device: string, key: string, evaluation = false) {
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

const target = ({ app, device }: Subject, scope: Scope) => {
  switch (scope) {
    case "device":
      return sha256Base64Url(JSON.stringify([app, device]))
    case "application":
      return app
    case "owner":
      return ""
  }
}

// Loading needs only the transaction, so background work without an actor can resolve a value too.
const reference = Effect.fnUntraced(function*(subject: Subject, value: unknown) {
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

const head = ({ id, definition }: Subject) => and(eq(revisions.owner, id), eq(revisions.key, definition.key))

type Override = typeof overrides.$inferSelect

// Picks the narrowest eligible override. A record newer than the head revision or of another version is corrupt.
const effective = Effect.fnUntraced(function*(subject: Subject, revision: number, records: ReadonlyArray<Override>) {
  const { definition, app } = subject
  const { key, fallback, schema } = definition

  for (const scope of priority) {
    if (!definition.scopes.includes(scope) || (scope !== "owner" && app === "system")) continue
    const record = records.find((row) => row.scope === scope && row.target === target(subject, scope))
    if (!record) continue
    if (record.version !== definition.version || record.revision > revision) {
      return yield* new SettingsError({ reason: "Corrupt" })
    }

    const value = yield* Schema.decodeUnknownEffect(schema)(record.value).pipe(
      Effect.catch(() => new SettingsError({ reason: "Corrupt" }))
    )
    return { key, revision, value, source: scope }
  }
  return { key, revision, value: fallback, source: "default" as const }
})

const load = Effect.fnUntraced(function*(subject: Subject) {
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

// Every subject belongs to one owner. One statement reads the head revisions and candidate overrides of all of them.
const loadMany = Effect.fnUntraced(function*(db: Database["Service"], subjects: ReadonlyArray<Subject>) {
  const [first] = subjects
  if (!first) return []

  const keys = [...new Set(subjects.map(({ definition }) => definition.key))]
  const targets = [
    ...new Set(subjects.flatMap((subject) => subject.definition.scopes.map((scope) => target(subject, scope))))
  ]
  const rows = yield* db.select({ key: revisions.key, revision: revisions.revision, override: overrides })
    .from(revisions)
    .leftJoin(
      overrides,
      and(eq(overrides.owner, revisions.owner), eq(overrides.key, revisions.key), inArray(overrides.target, targets))
    ).where(and(eq(revisions.owner, first.id), inArray(revisions.key, keys)))

  return yield* Effect.forEach(subjects, (subject) => {
    const matching = rows.filter((row) => row.key === subject.definition.key)
    const records = matching.flatMap((row) => row.override ? [row.override] : [])

    return effective(subject, matching[0]?.revision ?? 0, records)
  })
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

const cacheKey = (subject: Subject, revision: number) => {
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

const cachedResult = (definition: Definition, revision: number) =>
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

type Flag = "search.enabled" | "search.semantic"

/**
 * Evaluates flags for many apps at once, for an owner or an authorized demo guest. Maps each app to its enabled keys.
 * A positive result grants no resource access. In the caller's transaction, checks access and reads the blocked apps
 * and the head revisions once each. Returns the lookup to run after that transaction commits: it serves cache hits by
 * revision and loads every miss in one statement.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const flags = Effect.fn("Settings.flags")(
  function*(apps: ReadonlyArray<string>, device: string, keys: ReadonlyArray<Flag>) {
    const subjects = yield* Effect.forEach(
      apps,
      (app) => Effect.forEach(keys, (key) => subject(app, device, key, true))
    ).pipe(Effect.map((rows) => rows.flat()))

    return yield* evaluate(apps, keys, subjects)
  }
)

// Every subject belongs to one owner, so the head revisions are read once for all of them.
const evaluate = Effect.fnUntraced(
  function*(apps: ReadonlyArray<string>, keys: ReadonlyArray<Flag>, subjects: ReadonlyArray<Subject>) {
    const tx = yield* CurrentTransaction
    const [first] = subjects
    if (!first) return Effect.succeed<ReadonlyMap<string, ReadonlySet<string>>>(new Map())

    const blockedApps = keys.includes("search.enabled")
      ? yield* tx.select({ app: blockedCapabilities.app }).from(blockedCapabilities).where(and(
        eq(blockedCapabilities.capability, "search"),
        inArray(blockedCapabilities.app, apps)
      ))
      : []
    const heads = yield* tx.select({ key: revisions.key, revision: revisions.revision }).from(revisions).where(
      and(eq(revisions.owner, first.id), inArray(revisions.key, keys))
    )

    const db = yield* Database
    const cache = yield* ReadCache
    const blockedSearch = new Set(blockedApps.map(({ app }) => app))
    const current = new Map(heads.map(({ key, revision }) => [key, revision]))
    const pending = subjects.filter(({ app, definition }) =>
      definition.key !== "search.enabled" || !blockedSearch.has(app)
    )

    // A load that sees a newer revision fails that entry, so the retry reads every key at the revision the load saw.
    const lookup = Effect.gen(function*() {
      const loaded = yield* Effect.cached(loadMany(db, pending))

      return yield* Effect.forEach(pending, (entry, index) => {
        const expected = current.get(entry.definition.key) ?? 0

        return cache.read(
          cacheKey(entry, expected),
          cachedResult(entry.definition, expected),
          loaded.pipe(Effect.flatMap((values) => {
            const value = values[index]
            if (value && value.revision === expected) return Effect.succeed(value)

            current.set(entry.definition.key, value?.revision ?? expected)
            return Effect.fail(new SettingsError({ reason: "Conflict" }))
          }))
        )
      }, { concurrency: "unbounded" })
    }).pipe(
      Effect.retry({ times: 2, while: (error) => error instanceof SettingsError && error.reason === "Conflict" })
    )

    return Effect.map(lookup, (values) => {
      const enabled: ReadonlyMap<string, Set<string>> = new Map(apps.map((app) => [app, new Set()]))
      for (const [index, entry] of pending.entries()) {
        if (values[index]?.value === true) enabled.get(entry.app)?.add(entry.definition.key)
      }

      return enabled
    })
  }
)

/**
 * Evaluates one flag for an owner or an authorized demo guest. A positive result grants no resource access. Checks
 * access in the caller's transaction and returns the cached lookup to run after it commits.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const flag = Effect.fn("Settings.flag")(function*(app: string, device: string, key: Flag) {
  const lookup = yield* flags([app], device, [key])

  return Effect.map(lookup, (enabled) => enabled.get(app)?.has(key) === true)
})

type Change = { readonly scope: string; readonly revision: number }

const mutate = Effect.fnUntraced(
  function*(
    app: string,
    device: string,
    key: string,
    input: Change | Change & { readonly value: unknown }
  ) {
    const tx = yield* CurrentTransaction
    const actor = yield* CurrentActor
    const { traceId } = yield* RequestContext

    const user = yield* subject(app, device, key)
    const { definition, id } = user
    const { scope, revision } = input

    if (
      !Schema.is(scopes)(scope) || !definition.scopes.includes(scope) || !Number.isSafeInteger(revision) || revision < 0
    ) return yield* new SettingsError({ reason: "Invalid" })
    if ((app === "system") !== (scope === "owner")) return yield* new Forbidden()
    if (scope === "device" && !device) return yield* new SettingsError({ reason: "Invalid" })

    const setting = { owner: id, key, scope, target: target(user, scope) }
    const next = revision + 1
    const [changed] = revision === 0
      ? yield* tx.insert(revisions).values({ owner: id, key, revision: next }).onConflictDoNothing().returning()
      : yield* tx.update(revisions).set({ revision: next }).where(and(head(user), eq(revisions.revision, revision)))
        .returning()
    if (!changed) return yield* new SettingsError({ reason: "Conflict" })

    if ("value" in input) {
      const value = yield* Schema.decodeUnknownEffect(definition.schema)(input.value).pipe(
        Effect.catch(() => new SettingsError({ reason: "Invalid" }))
      )
      if (definition.kind === "credential") yield* reference(user, value)

      const stored = { value, version: definition.version, revision: next }
      yield* tx.insert(overrides).values({ ...setting, ...stored }).onConflictDoUpdate({
        target: [overrides.owner, overrides.key, overrides.scope, overrides.target],
        set: stored
      })
    } else {
      yield* tx.delete(overrides).where(
        and(
          eq(overrides.owner, id),
          eq(overrides.key, key),
          eq(overrides.scope, scope),
          eq(overrides.target, setting.target)
        )
      )
    }

    yield* audit("value" in input ? "setting.write" : "setting.reset", [app, key, scope, next].join("/"))
    if (actor?.kind === "owner") {
      yield* publish(tx, { app, name: "settings.updated", id: key, revision: next, trace: traceId }).pipe(
        Effect.catchTag("EventError", () => new SettingsError({ reason: "Invalid" }))
      )
    }
    return yield* load(user)
  }
)

/**
 * Validates and audits an override if the caller's revision is still current.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const write = (
  app: string,
  device: string,
  key: string,
  input: Change & { readonly value: unknown }
) => mutate(app, device, key, { scope: input.scope, revision: input.revision, value: input.value })

/**
 * Removes one override and returns the effective value at the new revision.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const reset = (app: string, device: string, key: string, input: Change) =>
  mutate(app, device, key, { scope: input.scope, revision: input.revision })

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

/**
 * Selects the enabled apps whose installation owner turned search on, for a caller without an actor such as the
 * share host. In the caller's transaction, reads the owner, the blocked apps and the head revision once each. Returns
 * the lookup to run after that transaction commits, as `flags` does.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const publicSearchEnabled = Effect.fn("Settings.publicSearchEnabled")(
  function*(apps: ReadonlyArray<string>) {
    const tx = yield* CurrentTransaction
    const request = yield* RequestContext

    const definition = definitions.get("search.enabled")
    if (!definition) return yield* new SettingsError({ reason: "Invalid" })

    const enabled = apps.filter((app) => request.apps.includes(app))
    const [account] = yield* tx.select({ id: owner.id }).from(owner).where(isNull(owner.bootstrap))
    if (!account || !enabled.length) return Effect.succeed<ReadonlyArray<string>>([])

    const subjects = enabled.map((app): Subject => ({ kind: "owner", id: account.id, app, device: "", definition }))
    const lookup = yield* evaluate(enabled, ["search.enabled"], subjects)

    return Effect.map(lookup, (flags) => enabled.filter((app) => flags.get(app)?.has("search.enabled") === true))
  }
)
