/**
 * Feature flag evaluation for owners, authorized demo guests and callers without an actor.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { ReadCache } from "@envoyos/cache/ReadCache"
import { CurrentTransaction, Database } from "@envoyos/database/Database"
import { blockedCapabilities } from "@envoyos/database/schema/Workloads"
import { RequestContext } from "@envoyos/identity/Contract"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { and, eq, inArray, isNull } from "drizzle-orm"
import { Effect } from "effect"

import { definitions } from "./Definitions.ts"
import { overrides, revisions } from "./Schema.ts"
import { cachedResult, cacheKey, effective, SettingsError, type Subject, subject, target } from "./Settings.ts"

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
 * The feature flags a caller may evaluate.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Flag = "search.enabled" | "search.semantic"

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
