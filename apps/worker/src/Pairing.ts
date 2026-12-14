/**
 * Device enrollment and host-bound worker credentials.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Clock, Config, Console, Effect, FileSystem, Schema } from "effect"

import { post, WorkerError } from "./Transport.ts"

const hostname = Schema.String.check(Schema.isPattern(/^[a-z0-9.-]+$/))
const domain = Config.schema(hostname, "OS_DOMAIN").pipe(Config.orElse(() => Config.schema(hostname, "DOMAIN")))
const path = Config.NonEmptyString("WORKER_FILE")
const credential = Schema.fromJsonString(Schema.Struct({
  server: Schema.String,
  token: Schema.RedactedFromValue(Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9_-]{43}$/)), {
    disallowEncode: true
  })
}))
/** @internal */
export const hosts = Effect.gen(function*() {
  const port = yield* Config.Port("HTTPS_PORT").pipe(Config.withDefault(443))
  const home = yield* Config.Literals(["", "home"], "OS_HOME_SUBDOMAIN").pipe(Config.withDefault(""))
  const suffix = (yield* domain) + (port === 443 ? "" : ":" + port)
  return {
    auth: "https://" + (home ? home + "." : "") + suffix + "/identity/",
    server: "https://api." + suffix + "/worker/"
  }
})

const Pair = Schema.Struct({ code: Schema.String, poll: Schema.String, pairUntil: Schema.Int })
const Poll = Schema.Union([
  Schema.Struct({ status: Schema.Literal("pending") }),
  Schema.Struct({ status: Schema.Literal("approved"), id: Schema.String, token: Schema.String })
])

/**
 * Displays the pairing code and stores the approved credential once.
 *
 * @stability unstable
 * @category enrollment
 * @since 0.0.1
 */
export const pair = Effect.fnUntraced(function*(app: string, label: string) {
  const fs = yield* FileSystem.FileSystem
  const file = yield* path
  if (yield* fs.exists(file)) return yield* new WorkerError({ reason: "FileExists" })

  const { auth, server } = yield* hosts
  const request = yield* post(auth + "pair", { app, label, kind: "worker", actions: ["execute"] }, Pair)
  yield* Console.log("Approve the worker code", request.code, "for", app, "as", label)

  while ((yield* Clock.currentTimeMillis) < request.pairUntil) {
    yield* Effect.sleep("10 seconds")
    const result = yield* post(auth + "poll", { poll: request.poll }, Poll)
    if (result.status === "pending") continue

    yield* fs.writeFileString(file, JSON.stringify({ server, token: result.token }), { mode: 0o600, flag: "wx" })
    return yield* Console.log("Paired machine", result.id)
  }
  return yield* new WorkerError({ reason: "PairExpired" })
})

/**
 * Checks the saved origin before constructing an authenticated worker client.
 *
 * @stability unstable
 * @category authentication
 * @since 0.0.1
 */
export const credentials = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const file = yield* path
  const { server } = yield* hosts
  const content = yield* fs.readFileString(file)
  const settings = yield* Schema.decodeUnknownEffect(credential)(content).pipe(
    Effect.mapError(() => new WorkerError({ reason: "InvalidCredential" }))
  )
  if (settings.server !== server) return yield* new WorkerError({ reason: "InvalidCredential" })

  return <A extends Schema.Constraint & { DecodingServices: never }>(action: string, payload: unknown, schema: A) =>
    post(server + action, payload, schema, settings.token)
})
/**
 * A request bound to the enrolled worker host.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Send = Effect.Success<typeof credentials>
