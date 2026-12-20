/**
 * The local host owns the swap. Core owns the generation and commits the new timers
 * and authority together, including the receipt for a lost activation response.
 * @stability unstable
 * @since 0.0.1
 */
import { Conflict, type Installation, record } from "@envoyos/applications/Registry"
import { installations, operations } from "@envoyos/applications/Schema"
import type { Call } from "@envoyos/identity/Contract"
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
import { Effect, Schema } from "effect"
import { isDeepStrictEqual } from "node:util"

type Command = typeof RestoreCommand.Type
type Review = Extract<Command, { action: "reviewRestore" }>

const missingFiles = Effect.fnUntraced(function*(call: Call, app: Installation, owner: OwnerId, input: Review) {
  const ids = [...new Set(input.work.flatMap((entry) => entry.files))]
  if (!ids.length) return new Set<string>()
  if (!app.grants.includes("storage.objects.read") || ids.length > 128) return new Set(ids)

  const objects = yield* Effect.forEach(ids, (id) => lookup(call.tx, { app: app.id, owner }, id, call.now))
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
    Effect.provide(StorageProvider.layer),
    Effect.timeout("10 seconds"),
    Effect.tapCause((cause) => Effect.logWarning("Restore file review fell back", cause)),
    Effect.orElseSucceed(() => [])
  )
  return new Set(ids.filter((_, index) => !available[index]))
})

const review = Effect.fnUntraced(function*(call: Call, app: Installation, owner: OwnerId, input: Review) {
  const missing = yield* missingFiles(call, app, owner, input)
  const timers = []
  const blocked = []
  const desired = new Map<string, boolean>()
  for (const item of input.work) {
    const ready = !item.files.some((id) => missing.has(id))
    if (item._tag === "Intent") desired.set(item.id, !desired.has(item.id) && ready)
    else if (ready) timers.push(item.timer)
    else blocked.push(item.timer.key)
  }

  const keys = input.intents.map(({ request }) => installedKey(request.key))
  const known = keys.length ?
    yield* call.tx.select().from(runs).where(and(
      eq(runs.app, app.id),
      eq(runs.principal, owner),
      inArray(runs.key, keys)
    )) :
    []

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
})

/** @internal */
export const restore = Effect.fn("Applications.restore")(function*(call: Call, input: Command) {
  if (call.origin !== "local" || call.actor?.kind !== "owner") return yield* new Forbidden()
  if (!call.actor.fresh) return yield* new FreshSignInRequired()
  const { tx, now } = call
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
      yield* tx.update(installations).set({ restoring: ticket, healthy: false, credential, restoreReceipt: receipt })
        .where(where)
      // A restored app can reuse record IDs. Never reopen links from the prior generation.
      yield* tx.update(shares).set({ revokedAt: now, snapshot: null, tokenDigest: null, passwordHash: null })
        .where(and(eq(shares.app, id), isNull(shares.revokedAt)))
      yield* freeze(tx, id, now)
      yield* record(call, app, "restore.freeze", app.revision, ticket)
    } else if (
      credential !== app.credential || !Schema.is(RestoreReceipt)(previous) || previous.point !== receipt.point
    ) return yield* new Conflict()
    return receipt
  }

  if (
    app.restoring !== ticket || app.credential !== credential || !Schema.is(RestoreReceipt)(previous) ||
    previous.point !== receipt.point
  ) return yield* new Conflict()
  if (input.action === "reviewRestore") return yield* review(call, app, call.actor.id, input)

  yield* tx.update(installations).set({ restoring: null, restoreGeneration: candidate, healthy: !input.stopped }).where(
    where
  )
  const counts = yield* reconcile(tx, id, now, call.actor.id, input.timers, input.blocked)
  const result = {
    ...receipt,
    ...counts,
    requiredBytes: 0,
    at: now,
    quarantined: counts.quarantined + receipt.quarantined,
    stage: candidate === generation + 1 ? "complete" as const : "recovered" as const
  }
  yield* tx.update(installations).set({ restoreReceipt: result }).where(where)
  yield* record(call, app, "restore." + result.stage, app.revision, ticket)
  return result
})
