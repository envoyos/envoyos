/**
 * Versioned workload schemas and admission policy.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { Database, type Transaction } from "@envoyos/database/Database"
import { BindingId, ObjectId, Uuid } from "@envoyos/sdk/Identifiers"
import { asc, eq } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Effect, Schema } from "effect"

import { reports, type Run } from "./Schema.ts"

/**
 * A submission or transition rejected before an unsafe action could run.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class JobError extends Schema.TaggedError<JobError>()("JobError", {
  reason: Schema.Literals(["Invalid", "Conflict", "Missing", "Denied", "Busy", "Expired"])
}) {}

/**
 * An unregistered job, invalid input or unsupported scope.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export const invalid = Effect.failSync(() => new JobError({ reason: "Invalid" }))

/**
 * An incompatible replay or stale transition.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export const conflict = Effect.failSync(() => new JobError({ reason: "Conflict" }))

/**
 * Input of `search.repair`, which rebuilds the document projection. It takes no options.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const repairInput = Schema.Struct({})

/**
 * Input of `report.generate`: the report target and an optional integration binding.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const reportInput = Schema.Struct({ resourceId: Uuid, bindingId: Schema.optionalKey(BindingId) })

/**
 * Input of `image.checksum`: a stored image owned by the submitting application.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const imageInput = Schema.Struct({ objectId: ObjectId })

/**
 * Input of `demo.echo`: bounded text and an optional wait for an owner signal.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const echoInput = Schema.Struct({
  message: Schema.String.check(Schema.isPattern(/^[A-Za-z ]{1,40}$/)),
  wait: Schema.optionalKey(Schema.Boolean)
})

/**
 * Compensation a job runs in the same transaction when its run ends in any terminal status but `completed`. It
 * returns the history details of what it undid, one entry each, in order.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type OnTerminal = (
  tx: Transaction,
  run: Run,
  now: number
) => Effect.Effect<ReadonlyArray<string>, EffectDrizzleQueryError>

// A report that reached approval uploaded a draft. Any other ending than publication withdraws it.
const withdrawDraft: OnTerminal = Effect.fnUntraced(function*(tx, run, now) {
  if (!run.checkpoint) return []

  yield* tx.update(reports).set({ compensated: now }).where(eq(reports.run, run.id))
  return ["draft withdrawn"]
})

const base = { version: 1, attempts: 3, timeout: 3600000, priority: 2 }
const definitions = [
  { ...base, name: "search.repair", scope: "system", group: "search", concurrency: 1, priority: 0, input: repairInput },
  {
    ...base,
    name: "report.generate",
    scope: "app",
    group: "reports",
    concurrency: 2,
    input: reportInput,
    onTerminal: withdrawDraft
  },
  {
    ...base,
    name: "image.checksum",
    scope: "app",
    group: "paired",
    concurrency: 4,
    timeout: 86400000,
    input: imageInput
  },
  { ...base, name: "demo.echo", scope: "app", group: "demo", concurrency: 2, input: echoInput }
] as const

type Definition = typeof definitions[number]

/**
 * Builds a registry and rejects duplicate name and version pairs at startup.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function register(entries: ReadonlyArray<Definition>) {
  const registry = new Map<string, Definition>()
  for (const definition of entries) {
    const key = definition.name + "@" + definition.version
    if (registry.has(key)) throw new Error("Duplicate job " + key)
    registry.set(key, definition)
  }
  return registry
}
const registry = register(definitions)

/**
 * Resolves a pinned job version without silently upgrading queued work.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const definition = (name: string, version = 1) => registry.get(name + "@" + version)

/**
 * Operator-visible execution policies of the platform's own jobs, with deadlines in milliseconds. Their `app` is
 * `system`, since any built-in surface may submit an app-scoped one.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const jobs = definitions.map(({ name, scope, version, group, concurrency, timeout, priority, attempts }) => ({
  app: "system",
  name,
  scope,
  version,
  group,
  concurrency,
  timeout,
  priority,
  attempts
}))

/**
 * Every job the owner can run: the platform's own, then each active installation's declared jobs in slug order. An
 * installed job's `app` is its installation id, the value its runs carry, and its `group` is the app's slug.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const catalogue = Effect.fn("Jobs.catalogue")(function*() {
  const rows = yield* (yield* Database).select({
    id: installations.id,
    slug: installations.slug,
    release: installations.release
  }).from(installations).where(eq(installations.status, "active")).orderBy(asc(installations.slug))

  const installed = rows.flatMap(({ id, slug, release }) =>
    (release.manifest.jobs ?? []).map(({ name, version, concurrency, timeout, attempts }) => ({
      app: id,
      name,
      scope: "app",
      version,
      group: slug,
      concurrency,
      timeout,
      priority: 2,
      attempts
    }))
  )

  return [...jobs, ...installed]
})

/**
 * Decodes only the fields declared by the job and enforces the application scope.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const validate = Effect.fnUntraced(function*(app: string, job: string, input: unknown) {
  const item = definition(job)
  if (!item || (app === "system") !== (item.scope === "system")) return yield* invalid

  return yield* Schema.decodeUnknownEffect(item.input, {
    onExcessProperty: "error"
  })(input).pipe(Effect.catchTag("SchemaError", () => invalid))
})
