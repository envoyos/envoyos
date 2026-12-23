/**
 * Persist the next action before running it. Core decides whether a lost activation
 * committed, and PostgreSQL decides whether a lost database rename committed.
 * @stability unstable
 * @since 0.0.1
 */
import { derive } from "@envoyos/applications/ProofKey"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { type PointRequest, restoreActive, RestoreReceipt } from "@envoyos/protocol/AppPoints"
import { Clock, Effect, FileSystem, Redacted, Schema } from "effect"

import { attach, checkOrigin, type Deployment, migrate, migrationSlot, render, runCompose } from "./AppCompose.ts"
import type { OperatorHost } from "./AppOperator.ts"
import { readSigned } from "./AppRelease.ts"
import { environment } from "./AppSettings.ts"
import { activate, verifyPool } from "./AppStartup.ts"
import type { summary } from "./AppState.ts"
import { HostPrecondition, HostStateInvalid, HostUsage, RecoveryRefused, ReviewChanged } from "./HostError.ts"
import { previewSpace, replace } from "./PointDatabase.ts"
import { capture, directory, load } from "./PointRecords.ts"
import { readRestore, type State } from "./RestoreState.ts"
import { releaseWork, reviewWork, settleWork } from "./RestoreWork.ts"
import { write, writeText } from "./StateFile.ts"

type Receipt = typeof RestoreReceipt.Type
type Request = Exclude<typeof PointRequest.Type, { action: "snapshot" }>

/**
 * Restore an application from a recovery point.
 * @internal
 */
export const restoreApp = Effect.fn("Agent.restoreApp")(function*<E>(
  host: OperatorHost,
  app: Deployment,
  dir: string,
  row: typeof summary.Type,
  request: Request,
  operation: string,
  stopped: boolean,
  progress: (receipt: Receipt) => Effect.Effect<void, E>
) {
  const fs = yield* FileSystem.FileSystem
  const { id, slug, revision } = request
  const root = directory(host, id)
  const file = root + "/restore.json"
  const prior = yield* readRestore(root)
  const ticket = request.action === "repairRestore" ? request.ticket : operation
  const resume = prior?.receipt.ticket === ticket ? prior : undefined
  if (prior && !resume && restoreActive(prior.receipt.stage)) {
    return yield* new RecoveryRefused({ message: "Finish the existing restore first.", reason: "InProgress" })
  }
  if (request.action === "repairRestore" && !resume) {
    return yield* new RecoveryRefused({ message: "No matching interrupted restore.", reason: "Missing" })
  }
  if (
    resume && (resume.receipt.id !== id || resume.receipt.revision !== revision ||
      resume.digest !== row.digest || resume.stopped !== stopped ||
      request.action === "restore" && resume.receipt.point !== request.point)
  ) return yield* new ReviewChanged({ message: "Restore identity changed. Refresh recovery points and review again." })
  if (resume && !restoreActive(resume.receipt.stage)) {
    yield* progress(resume.receipt)
    if (resume.receipt.stage === "recovered") {
      return yield* new HostStateInvalid({ message: "Restore failed. The safety copy is active.", file })
    }
    return
  }

  const postgres = yield* host.postgres
  const { release, publisher, digest } = yield* readSigned(dir + "/release.json")
  const fields = release.manifest.settings ?? []
  const settings = Effect.fnUntraced(function*(key: string) {
    const entry = yield* load(host, id, key)
    if (
      entry.publisher !== publisher || entry.point.slug !== slug || entry.schema.max < release.schema.min ||
      entry.schema.min > release.schema.max
    ) return yield* new HostUsage({ message: "Choose a point compatible with the current publisher and schema." })

    if (Object.keys(entry.settings).some((key) => !fields.some((field) => field.key === key))) {
      return yield* new HostUsage({ message: "Choose a point compatible with the current settings." })
    }

    return yield* environment(fields, entry.settings, {})
  })

  yield* verifyPool(postgres, dir, app)
  const create = Effect.fnUntraced(function*() {
    if (request.action !== "restore" || request.point === ticket || !row.restoreGeneration || row.pending) {
      return yield* new HostPrecondition({
        message: "Refresh recovery points before restoring.",
        next: "Refresh recovery points."
      })
    }
    yield* migrationSlot(postgres)
    yield* settings(request.point)
    const requiredBytes = yield* previewSpace(postgres, id, request.point)
    return {
      token: opaqueToken(),
      digest,
      stopped,
      receipt: {
        id,
        slug,
        revision,
        ticket,
        point: request.point,
        at: yield* Clock.currentTimeMillis,
        generation: row.restoreGeneration,
        candidate: row.restoreGeneration + 1,
        stage: "checking" as const,
        requiredBytes,
        scheduled: 0,
        removed: 0,
        quarantined: 0,
        uncertain: 0,
        suppressed: 0
      }
    }
  })
  let state: typeof State.Type = resume ?? (yield* create())
  const token = state.token
  if (!token) return yield* new RecoveryRefused({ message: "Missing restore credential.", reason: "Missing" })
  const save = Effect.fnUntraced(function*(stage: Receipt["stage"], changes: Partial<Receipt> = {}) {
    const receipt = { ...state.receipt, ...changes, stage, at: yield* Clock.currentTimeMillis }
    const next = { ...state, receipt }
    yield* write(file, next)
    state = next
    yield* progress(receipt)
  })
  const target = () => ({
    receipt: state.receipt,
    digest,
    credential: sha256Base64Url(token),
    proofKey: Redacted.value(derive(Redacted.make(token)))
  })
  const seal = Effect.fnUntraced(function*(result: unknown) {
    const receipt = yield* Schema.decodeUnknownEffect(RestoreReceipt)(result)
    if (
      receipt.ticket !== ticket || receipt.id !== id || receipt.point !== state.receipt.point ||
      restoreActive(receipt.stage)
    ) return yield* new RecoveryRefused({ message: "No final recovery receipt.", reason: "Mismatch" })
    yield* releaseWork(postgres, id, state.review?.plan.pending ?? [])
    const final = { receipt, digest, stopped, token: null }
    yield* write(file, final)
    state = final
    yield* progress(receipt)
  })
  const stop = runCompose(dir, app, "stop", "--timeout", "30")
  const restore = Effect.fnUntraced(function*() {
    const { point, generation, candidate } = state.receipt
    const key = candidate === generation + 2 ? ticket : point
    yield* stop
    if (state.receipt.stage === "frozen" || state.receipt.stage === "copying") {
      yield* save("copying")
      yield* capture(host, app, dir, ticket, "safety", point)
      yield* settings(ticket)
      const safety = yield* load(host, id, ticket)
      yield* save("swapping", { requiredBytes: Math.max(0, state.receipt.requiredBytes - safety.point.bytes) })
    }
    if (state.receipt.stage === "swapping" || state.receipt.stage === "recovering") {
      yield* replace(postgres, id, key, ticket)
      yield* save("migrating", { requiredBytes: 0 })
    }
    if (state.receipt.stage === "migrating") {
      yield* writeText(dir + "/settings.env", yield* settings(key))
      yield* writeText(dir + "/credential", token)
      yield* render(dir, app, token, yield* fs.readFileString(root + "/postgres"))
      yield* migrate(postgres, dir, app, yield* fs.readFileString(root + "/migrator"))
      yield* save("reconciling")
    }
    if (!state.review) {
      const review = yield* reviewWork(host, postgres, id, target())
      state = { ...state, review }
      yield* save("verifying", { suppressed: review.plan.acknowledged.length, quarantined: review.plan.quarantined })
    }
    const review = state.review
    if (!review) return yield* new HostStateInvalid({ message: "Missing reconciliation plan.", file })
    yield* settleWork(postgres, id, review)
    if (!stopped) {
      yield* activate(host, dir, app, 120)
      yield* checkOrigin(app)
    }

    yield* save("activating")
    yield* seal(
      yield* host.request({
        ...target(),
        action: "activateRestore",
        stopped,
        timers: review.plan.timers,
        blocked: review.plan.blocked
      })
    )
  })

  const execute = Effect.gen(function*() {
    if (state.receipt.stage === "blocked") yield* save(state.resume ?? "checking")
    if (!resume) yield* save("checking")
    const frozen = yield* Schema.decodeUnknownEffect(RestoreReceipt)(
      yield* host.request({ ...target(), action: "freezeRestore" })
    )
    if (!restoreActive(frozen.stage)) return yield* seal(frozen)
    if (state.receipt.stage === "checking") yield* save("frozen")
    yield* attach(postgres, app)
    const attempted = yield* Effect.result(restore())
    if (attempted._tag === "Success") return

    // A lost activation reply may mean the candidate is already serving traffic.
    // Only a replay of the same ticket can settle it safely.
    const { stage, generation, candidate } = state.receipt
    if (candidate !== generation + 1 || !["swapping", "migrating", "verifying", "reconciling"].includes(stage)) {
      return yield* Effect.fail(attempted.failure)
    }
    state = { receipt: state.receipt, digest, token, stopped }
    yield* save("recovering", { candidate: generation + 2 })
    yield* restore()
  })
  yield* execute.pipe(Effect.catch(() => Effect.gen(function*() {
    if (restoreActive(state.receipt.stage)) {
      state = { ...state, resume: state.receipt.stage }
      yield* save("blocked")
    }
    return yield* new RecoveryRefused({
      message: "Restore blocked. Check the host and retry the recorded operation.",
      reason: "InProgress"
    })
  })))
  if (state.receipt.stage === "recovered") {
    return yield* new HostStateInvalid({ message: "Restore failed. The safety copy is active.", file })
  }
})
