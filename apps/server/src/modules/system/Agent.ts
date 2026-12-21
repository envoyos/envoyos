/**
 * Publish a complete encrypted request with an exclusive link. Only the host writes receipts.
 * @stability unstable
 * @since 0.0.1
 */
import { seal } from "@envoyos/applications/Envelope"
import { Conflict } from "@envoyos/applications/Registry"
import type { Call } from "@envoyos/identity/Contract"
import { Agent, type Request, Ticket } from "@envoyos/protocol/Agent"
import { type ConfigurationEdit, configurationPlan } from "@envoyos/protocol/HostProviders"
import { Forbidden, FreshSignInRequired } from "@envoyos/sdk/Errors"
import { Uuid } from "@envoyos/sdk/Identifiers"
import { contentDisposition } from "@envoyos/storage/ContentDisposition"
import { Clock, Effect, FileSystem, Option, Schema } from "effect"
import { HttpServerResponse } from "effect/http"
import { randomUUID } from "node:crypto"

import { HostDirectories } from "../../config/HostDirectories.ts"

const directory = HostDirectories.useSync(({ agent }) => agent)

/** @internal */
export const readAgent = Effect.gen(function*() {
  const root = yield* directory
  if (Option.isNone(root)) return null
  const fs = yield* FileSystem.FileSystem
  const file = root.value + "/out/status.json"
  if (!(yield* fs.exists(file))) return null
  return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Agent))(yield* fs.readFileString(file))
})

/**
 * Ask the host agent to start a sleeping installation. The agent reads `/exchange/in/wake-<installation>` within its
 * two-second loop and deletes it. A marker that already exists is the same request.
 * @internal
 */
export const wakeInstallation = Effect.fnUntraced(function*(installation: string) {
  const root = yield* directory
  if (Option.isNone(root) || !Schema.is(Uuid)(installation)) return

  const fs = yield* FileSystem.FileSystem

  yield* fs.writeFileString(root.value + "/in/wake-" + installation, "", { flag: "wx" }).pipe(
    Effect.catchReason("PlatformError", "AlreadyExists", () => Effect.void)
  )
})

/** @internal */
export const reviewConfiguration = Effect.fnUntraced(function*(edit: typeof ConfigurationEdit.Type) {
  const state = yield* readAgent
  if (!state?.providers || (yield* Clock.currentTimeMillis) - state.at > 90000) return yield* new Conflict()

  const plan = configurationPlan(state.providers, edit)
  if (!plan) return yield* new Conflict()

  return plan
})

/** @internal */
export const freshOwner = Effect.fnUntraced(function*(call: Pick<Call, "actor">) {
  if (call.actor?.kind !== "owner") return yield* new Forbidden()
  if (!call.actor.fresh) return yield* new FreshSignInRequired()

  return call.actor
})

/** @internal */
export const queue = Effect.fnUntraced(function*(call: Pick<Call, "actor">, request: typeof Request.Type) {
  const root = yield* directory
  const at = yield* Clock.currentTimeMillis
  const status = yield* readAgent
  if (Option.isNone(root) || !status || at - status.at > 90000 || !call.actor?.fresh || call.actor.kind !== "owner") {
    return yield* new Conflict()
  }
  const fs = yield* FileSystem.FileSystem
  const key = yield* fs.readFileString(root.value + "/out/key")
  const id = request.action === "configuration" || (request.action === "domain" && request.step === "stage")
    ? request.operation
    : randomUUID()

  if (request.action === "configuration") {
    if (status.history.some((entry) => entry.id === id && entry.owner === call.actor?.id)) return { id }
    const plan = status.providers && configurationPlan(status.providers, request.edit)
    if (!plan || (plan.restart && !request.approveRestart)) return yield* new Conflict()
  }

  const path = root.value + "/in"
  const file = yield* fs.makeTempFileScoped({ directory: path })
  const body = yield* Schema.encodeEffect(Schema.fromJsonString(Ticket))({ id, owner: call.actor.id, at, request })
  yield* fs.writeFileString(file, seal(key, body))
  yield* fs.link(file, path + "/request").pipe(Effect.mapError(() => new Conflict()))
  return { id }
}, Effect.scoped)

/** @internal */
export const download = Effect.fnUntraced(function*(call: Pick<Call, "actor">, id: string) {
  yield* freshOwner(call)

  const root = yield* directory
  const status = yield* readAgent
  const row = status?.managed.find((item) => item.id === id)
  if (Option.isNone(root) || !row || row.exportUntil <= (yield* Clock.currentTimeMillis)) return yield* new Conflict()

  return yield* HttpServerResponse.file(root.value + "/out/" + id + ".dump", {
    headers: {
      "content-disposition": contentDisposition("attachment", row.slug + ".dump"),
      "cache-control": "no-store",
      "content-type": "application/octet-stream"
    }
  })
})
