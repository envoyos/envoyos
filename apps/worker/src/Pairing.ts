/**
 * Device enrollment and host-bound worker credentials.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { identityDevice } from "@envoyos/api/Identity"
import { Clock, Config, Console, Effect, FileSystem, Schedule, Schema } from "effect"
import { HttpApiClient } from "effect/http-api"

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

/**
 * Displays the pairing code and stores the approved credential once. A poll that fails in transport retries with
 * backoff until the pairing expires.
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
  const client = yield* HttpApiClient.fromGroup(identityDevice, { baseUrl: new URL(auth).origin })
  // Only a failed or busy transport is worth another try. A refusal or an unknown pairing stops at once.
  const send = <A, E extends { readonly _tag: string }, R>(effect: Effect.Effect<A, E, R>) =>
    effect.pipe(
      Effect.timeout("10 seconds"),
      Effect.mapError((error) =>
        new WorkerError({
          reason: error._tag === "SchemaError"
            ? "InvalidResponse"
            : error._tag === "Forbidden"
            ? "Unauthorized"
            : error._tag === "Missing"
            ? "PairExpired"
            : ["HttpClientError", "TimeoutError", "Unavailable", "RateLimited"].includes(error._tag)
            ? "Unavailable"
            : "Refused"
        })
      )
    )
  const request = yield* send(
    client.pair({ payload: { app, label, kind: "worker", actions: ["execute"] } })
  )
  yield* Console.log("Approve the worker code", request.code, "for", app, "as", label)

  while ((yield* Clock.currentTimeMillis) < request.pairUntil) {
    yield* Effect.sleep("10 seconds")
    const left = request.pairUntil - (yield* Clock.currentTimeMillis)
    const result = yield* send(client.poll({ payload: { poll: request.poll } })).pipe(
      Effect.retry({
        while: (error) => error.reason === "Unavailable",
        schedule: Schedule.exponential("1 second").pipe(Schedule.upTo({ duration: Math.max(0, left) }))
      })
    )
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
