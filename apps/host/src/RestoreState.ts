/**
 * The private operation survives host restarts. Console sees only the receipt.
 * @stability unstable
 * @since 0.0.1
 */
import { fingerprint } from "@envoyos/applications/Release"
import { restoreActive, RestoreReceipt } from "@envoyos/protocol/AppPoints"
import { RestorePlan } from "@envoyos/protocol/AppRestore"
import { Effect, FileSystem, Schema } from "effect"

import { HostStateInvalid } from "./HostError.ts"
import { write } from "./StateFile.ts"

const uuid = Schema.String.check(Schema.isUUID())

/**
 * The saved state of an application restore.
 * @internal
 */
export const State = Schema.Struct({
  receipt: RestoreReceipt,
  digest: fingerprint,
  token: Schema.NullOr(Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{43}$/))),
  stopped: Schema.Boolean,
  resume: Schema.optionalKey(RestoreReceipt.fields.stage),
  review: Schema.optionalKey(Schema.Struct({ plan: RestorePlan, ids: Schema.Array(uuid) }))
})

/**
 * Read the restore state under an app directory, if any.
 * @internal
 */
export const readRestore = Effect.fnUntraced(function*(root: string) {
  const fs = yield* FileSystem.FileSystem
  const file = root + "/restore.json"
  const unreadable = () =>
    new HostStateInvalid({ message: "Cannot read " + file + " in the installation directory.", file })

  if (!(yield* fs.exists(file).pipe(Effect.mapError(unreadable)))) return

  return yield* fs.readFileString(file).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(State))),
    Effect.mapError(unreadable)
  )
})

/**
 * The restore receipts of every application in a project.
 * @internal
 */
export const restoreReceipts = Effect.fnUntraced(function*(project: string) {
  const fs = yield* FileSystem.FileSystem
  const root = "state/applications/" + project
  const results = []
  const unreadable = () =>
    new HostStateInvalid({ message: "Cannot read " + root + " in the installation directory.", file: root })

  if (!(yield* fs.exists(root).pipe(Effect.mapError(unreadable)))) return []
  for (const id of yield* fs.readDirectory(root).pipe(Effect.mapError(unreadable))) {
    if (!Schema.is(uuid)(id)) continue
    const saved = yield* readRestore(root + "/" + id)
    if (saved?.receipt.id === id) results.push(saved.receipt)
  }
  return results
})

/**
 * Mark an active restore as blocked. A restart can fail before the operator is reachable, so repair stays available.
 * @internal
 */
export const blockRestore = Effect.fnUntraced(function*(project: string, id: string, ticket: string, at: number) {
  const root = "state/applications/" + project + "/" + id
  const saved = yield* readRestore(root)
  if (
    !saved || saved.receipt.ticket !== ticket || !restoreActive(saved.receipt.stage) ||
    saved.receipt.stage === "blocked"
  ) return
  yield* write(root + "/restore.json", {
    ...saved,
    resume: saved.receipt.stage,
    receipt: { ...saved.receipt, stage: "blocked", at }
  })
})
