/**
 * Consume each download once, even when two owner tabs follow the same link.
 * @stability unstable
 * @since 0.0.1
 */
import { Conflict } from "@envoyos/applications/Registry"
import { downloadWindow, kitLimit } from "@envoyos/protocol/RecoveryKit"
import { contentDisposition } from "@envoyos/storage/ContentDisposition"
import { Clock, Effect, FileSystem, Option } from "effect"
import { HttpServerResponse } from "effect/http"

import { HostDirectories } from "../../config/HostDirectories.ts"
import { freshOwner, readAgent } from "./Agent.ts"

/**
 * Serves a completed recovery kit to its fresh owner once, within the download window.
 * @internal
 */
export const downloadKit = Effect.fnUntraced(function*(id: string) {
  const actor = yield* freshOwner()

  const { agent } = yield* HostDirectories
  if (Option.isNone(agent)) return yield* new Conflict()

  const root = agent.value
  const fs = yield* FileSystem.FileSystem
  const now = yield* Clock.currentTimeMillis
  const status = yield* readAgent
  const receipt = status?.history.find((row) => row.id === id)
  if (
    !receipt || receipt.action !== "kit" || receipt.owner !== actor.id || receipt.phase !== "complete" ||
    receipt.at > now || now - receipt.at >= downloadWindow
  ) return yield* new Conflict()

  const path = root + "/out/kit-" + id
  const info = yield* fs.lstat(path).pipe(Effect.mapError(() => new Conflict()))
  if (info.type !== "File" || Number(info.size) === 0 || info.size > BigInt(kitLimit)) return yield* new Conflict()

  yield* fs.writeFileString(root + "/in/claimed-" + id, "", { flag: "wx", mode: 0o600 })
    .pipe(Effect.mapError(() => new Conflict()))

  return yield* HttpServerResponse.file(path, {
    headers: {
      "content-disposition": contentDisposition("attachment", "envoyos-" + id + ".envoyos"),
      "cache-control": "private, no-store",
      "content-type": "application/octet-stream",
      "x-content-type-options": "nosniff"
    }
  })
})
