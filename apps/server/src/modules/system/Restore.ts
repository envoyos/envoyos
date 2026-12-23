/**
 * The local host owns the swap. Core owns the generation and commits the new timers
 * and authority together, including the receipt for a lost activation response.
 * @stability unstable
 * @since 0.0.1
 */
import * as ProofKey from "@envoyos/applications/ProofKey"
import { Conflict, type Installation, record } from "@envoyos/applications/Registry"
import { installations, operations } from "@envoyos/applications/Schema"
import { CurrentTransaction, type Database } from "@envoyos/database/Database"
import { CurrentActor, RequestContext, type RequestServices } from "@envoyos/identity/Contract"
import { RestoreReceipt } from "@envoyos/protocol/AppPoints"
import type { RestoreCommand, RestorePlan } from "@envoyos/protocol/AppRestore"
import { Forbidden, FreshSignInRequired } from "@envoyos/sdk/Errors"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { shares } from "@envoyos/sharing/Schema"
import { lookup } from "@envoyos/storage/Objects"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { installedKey } from "@envoyos/workflows/Installed"
import { freeze, reconcile } from "@envoyos/workflows/Restore"
import { runs } from "@envoyos/workflows/Schema"
import { and, eq, inArray, isNull } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Effect, Redacted, Schema } from "effect"
import type { SqlError } from "effect/sql/SqlError"
import { isDeepStrictEqual } from "node:util"

type Command = typeof RestoreCommand.Type
type Review = Extract<Command, { action: "reviewRestore" }>

/**
 * Runs `work` in its own short transaction as the operator.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Transact = <A, E>(
  work: Effect.Effect<A, E, RequestServices>
) => Effect.Effect<A, E | EffectDrizzleQueryError | SqlError, Database>

type Stored = Effect.Success<ReturnType<typeof lookup>>

// Only the database reads. The provider checks run after the transaction commits.
const reviewReads = Effect.fnUntraced(function*(app: Installation, owner: OwnerId, input: Review) {
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext

  const ids = [...new Set(input.work.flatMap((entry) => entry.files))]
  // Without the grant, or past 128 files, every referenced file counts as missing.
  const readable = app.grants.includes("storage.objects.read") && ids.length <= 128
  const objects = readable && ids.length
    ? yield* Effect.forEach(ids, (id) => lookup(tx, { app: app.id, owner }, id, now))
    : undefined

  const keys = input.intents.map(({ request }) => installedKey(request.key))
  const known = keys.length ?
    yield* tx.select().from(runs).where(and(
      eq(runs.app, app.id),
      eq(runs.principal, owner),
      inArray(runs.key, keys)
    )) :
    []

  return { app, owner, ids, objects, known }
})

const missingFiles = Effect.fnUntraced(function*(
  ids: ReadonlyArray<string>,
  objects: ReadonlyArray<Stored> | undefined
) {
  if (!ids.length) return new Set<string>()
  if (!objects) return new Set(ids)

  const check = Effect.gen(function*() {
    const provider = yield* StorageProvider
    return yield* Effect.forEach(objects, (object) =>
      object
        ? provider.head(object.location, object.key).pipe(
          Effect.map((head) => head.size === object.bytes),
          Effect.tapCause((cause) => Effect.logWarning("Restore file check fell back", cause)),
          Effect.orElseSucceed(() => false)
        )
        : Effect.succeed(false), { concurrency: 4 })
  })

  // A provider outage holds only work that depends on its files.
  const available = yield* check.pipe(
    Effect.timeout("10 seconds"),
    Effect.tapCause((cause) => Effect.logWarning("Restore file review fell back", cause)),
    Effect.orElseSucceed(() => [])
  )
  return new Set(ids.filter((_, index) => !available[index]))
})

const review = (
  { app, owner, known }: Effect.Success<ReturnType<typeof reviewReads>>,
  input: Review,
  missing: ReadonlySet<string>
) => {
  const timers = []
  const blocked = []
  const desired = new Map<string, boolean>()
  for (const item of input.work) {
    const ready = !item.files.some((id) => missing.has(id))
    if (item._tag === "Intent") desired.set(item.id, !desired.has(item.id) && ready)
    else if (ready) timers.push(item.timer)
    else blocked.push(item.timer.key)
  }

  const acknowledged = []
  const pending = []
  let quarantined = 0
  for (const intent of input.intents) {
    const { job, version, key, input: payload } = intent.request
    const run = known.find((row) => row.job === job && row.key === installedKey(key))
    const definition = app.release.manifest.jobs?.find((row) => row.name === job && row.version === version)
    if (intent.installation !== app.id || intent.owner !== owner) quarantined++
    else if (run) {
      if (run.status === "completed" && run.version === version && isDeepStrictEqual(run.input, payload)) {
        acknowledged.push({ id: intent.id, run: run.id })
      } else quarantined++
    } else if (
      desired.get(intent.id) && intent.revision === app.revision && definition?.outbox &&
      app.grants.includes("jobs.run") && !definition.capabilities?.some((grant) => !app.grants.includes(grant))
    ) {
      pending.push(intent.id)
    } else quarantined++
    desired.delete(intent.id)
  }

  return {
    timers,
    blocked,
    acknowledged,
    pending,
    quarantined: quarantined + desired.size
  } satisfies typeof RestorePlan.Type
}

// `proofKey` is the restored credential's proof key, sealed before the transaction.
const decide = Effect.fnUntraced(function*(input: Command, proofKey: string) {
  const actor = yield* CurrentActor
  const { origin } = yield* RequestContext

  if (origin !== "local" || actor?.kind !== "owner") return yield* new Forbidden()
  if (!actor.fresh) return yield* new FreshSignInRequired()
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext
  const { receipt, credential } = input
  const { id, slug, ticket, generation, candidate } = receipt
  const where = eq(installations.id, id)
  const [app] = yield* tx.select().from(installations).where(where).for("update")
  if (
    !app || app.slug !== slug || app.digest !== input.digest || app.status !== "active" ||
    app.revision !== receipt.revision || !app.credential
  ) return yield* new Conflict()

  const previous = app.restoreReceipt
  if (
    Schema.is(RestoreReceipt)(previous) && previous.ticket === ticket && !app.restoring &&
    app.restoreGeneration === previous.candidate && previous.point === receipt.point
  ) return previous

  if (generation !== app.restoreGeneration || (candidate !== generation + 1 && candidate !== generation + 2)) {
    return yield* new Conflict()
  }
  if (input.action === "freezeRestore") {
    if (app.restoring && app.restoring !== ticket) return yield* new Conflict()
    const [update] = yield* tx.select().from(operations).where(eq(operations.installation, id))
    if (update) return yield* new Conflict()

    if (!app.restoring) {
      yield* tx.update(installations).set({
        restoring: ticket,
        healthy: false,
        credential,
        proofKey,
        restoreReceipt: receipt
      }).where(where)
      // A restored app can reuse record IDs. Never reopen links from the prior generation.
      yield* tx.update(shares).set({ revokedAt: now, snapshot: null, tokenDigest: null, passwordHash: null })
        .where(and(eq(shares.app, id), isNull(shares.revokedAt)))
      yield* freeze(tx, id, now)
      yield* record(app, "restore.freeze", app.revision, ticket)
    } else if (
      credential !== app.credential || !Schema.is(RestoreReceipt)(previous) || previous.point !== receipt.point
    ) return yield* new Conflict()
    return receipt
  }

  if (
    app.restoring !== ticket || app.credential !== credential || !Schema.is(RestoreReceipt)(previous) ||
    previous.point !== receipt.point
  ) return yield* new Conflict()
  if (input.action === "reviewRestore") {
    return { _tag: "Review" as const, reads: yield* reviewReads(app, actor.id, input) }
  }

  yield* tx.update(installations).set({ restoring: null, restoreGeneration: candidate, healthy: !input.stopped }).where(
    where
  )
  const counts = yield* reconcile(tx, id, now, actor.id, input.timers, input.blocked)
  const result = {
    ...receipt,
    ...counts,
    requiredBytes: 0,
    at: now,
    quarantined: counts.quarantined + receipt.quarantined,
    stage: candidate === generation + 1 ? "complete" as const : "recovered" as const
  }
  yield* tx.update(installations).set({ restoreReceipt: result }).where(where)
  yield* record(app, "restore." + result.stage, app.revision, ticket)
  return result
})

/**
 * Applies one restore command for the local owner. A review reads in one transaction and checks the provider for
 * each referenced file after it commits, so the installation lock is never held across storage calls. The other
 * actions run in one transaction.
 *
 * @internal
 */
export const restore = Effect.fn("Applications.restore")(
  function*(transact: Transact, input: Command) {
    const proofKey = yield* ProofKey.seal(input.receipt.id, Redacted.make(input.proofKey))
    const decided = yield* transact(decide(input, proofKey))
    if (input.action !== "reviewRestore" || !("_tag" in decided) || decided._tag !== "Review") return decided

    const missing = yield* missingFiles(decided.reads.ids, decided.reads.objects)

    return review(decided.reads, input, missing)
  }
)
