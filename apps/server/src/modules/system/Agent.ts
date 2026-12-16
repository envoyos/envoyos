/**
 * Publish a complete encrypted request with an exclusive link. Only the host writes receipts.
 * @stability unstable
 * @since 0.0.1
 */
import { seal } from "@envoyos/applications/Envelope"
import { Conflict } from "@envoyos/applications/Registry"
import type { Call } from "@envoyos/identity/Contract"
import { Agent, type Request, Ticket } from "@envoyos/protocol/Agent"
import { Clock, Config, Effect, FileSystem, Option, Schema } from "effect"
import { randomUUID } from "node:crypto"

const directory = Config.option(Config.NonEmptyString("OS_AGENT_DIR"))

/** @internal */
export const readAgent = Effect.gen(function*() {
  const root = yield* directory
  if (Option.isNone(root)) return null
  const fs = yield* FileSystem.FileSystem
  const file = root.value + "/out/status.json"
  if (!(yield* fs.exists(file))) return null
  return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Agent))(yield* fs.readFileString(file))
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
  const id = randomUUID()
  const path = root.value + "/in"
  const file = yield* fs.makeTempFileScoped({ directory: path })
  const body = yield* Schema.encodeEffect(Schema.fromJsonString(Ticket))({ id, owner: call.actor.id, at, request })
  yield* fs.writeFileString(file, seal(key, body))
  yield* fs.link(file, path + "/request").pipe(Effect.mapError(() => new Conflict()))
  return { id }
}, Effect.scoped)
