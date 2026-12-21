/**
 * A kit is current only after encryption completes. Never infer off-site storage.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, FileSystem } from "effect"
import { randomUUID } from "node:crypto"

import { writeText } from "./Installation.ts"

/** @internal */
export const invalidateKit = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  yield* fs.makeDirectory("evidence", { recursive: true })
  yield* fs.chmod("evidence", 0o755)
  yield* writeText("evidence/generation", randomUUID(), 0o644)
})

/** @internal */
export const kitStatus = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const saved = (yield* fs.exists("kit-saved")) ? (yield* fs.stat("kit-saved")).mtime : undefined
  const savedAt = saved?._tag === "Some" ? saved.value.getTime() : 0
  const required = !savedAt || !(yield* fs.exists("evidence/generation")) ||
    (yield* fs.readFileString("kit-saved")) !== (yield* fs.readFileString("evidence/generation"))
  return { savedAt, required }
})
