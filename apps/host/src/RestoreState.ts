/**
 * The private operation survives host restarts. Console sees only the receipt.
 * @stability unstable
 * @since 0.0.1
 */
import { fingerprint } from "@envoyos/applications/Release"
import { restoreActive, RestoreReceipt } from "@envoyos/protocol/AppPoints"
import { RestorePlan } from "@envoyos/protocol/AppRestore"
import { Effect, FileSystem, Schema } from "effect"

import { write } from "./Installation.ts"

const uuid = Schema.String.check(Schema.isUUID())

/** @internal */
export const State = Schema.Struct({
  receipt: RestoreReceipt,
  digest: fingerprint,
  token: Schema.NullOr(Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{43}$/))),
  stopped: Schema.Boolean,
  resume: Schema.optionalKey(RestoreReceipt.fields.stage),
  review: Schema.optionalKey(Schema.Struct({ plan: RestorePlan, ids: Schema.Array(uuid) }))
})

/** @internal */
export const readRestore = Effect.fnUntraced(function*(root: string) {
  const fs = yield* FileSystem.FileSystem
  const file = root + "/restore.json"
  if (!(yield* fs.exists(file))) return
  return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(State))(yield* fs.readFileString(file))
})

/** @internal */
export const restoreReceipts = Effect.fnUntraced(function*(project: string) {
  const fs = yield* FileSystem.FileSystem
  const root = "state/applications/" + project
  const results = []
  if (!(yield* fs.exists(root))) return []
  for (const id of yield* fs.readDirectory(root)) {
    if (!Schema.is(uuid)(id)) continue
    const saved = yield* readRestore(root + "/" + id)
    if (saved?.receipt.id === id) results.push(saved.receipt)
  }
  return results
})

/** @internal A restart can fail before the operator is reachable. Keep repair available. */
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
