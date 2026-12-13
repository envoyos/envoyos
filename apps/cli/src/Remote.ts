/**
 * Terminal credentials are scoped to the exact HTTPS installation in the OS keychain.
 * @stability unstable
 * @since 0.0.1
 */
import { Entry } from "@napi-rs/keyring"
import { Config, Console, Effect, Redacted, Schema } from "effect"

const pair = Schema.decodeUnknownEffect(Schema.Struct({ code: Schema.String, poll: Schema.String }))
const poll = Schema.decodeUnknownEffect(Schema.Union([
  Schema.Struct({ status: Schema.Literal("pending") }),
  Schema.Struct({ status: Schema.Literal("approved"), token: Schema.String })
]))

const credential = <A>(read: () => A) => Effect.try({ try: read, catch: () => "OS credential store unavailable." })

/**
 * Validate the deployment before retrieving a bearer credential. Never follow redirects.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const remote = Effect.gen(function*() {
  const domain = yield* Config.String("OS_DOMAIN").pipe(Config.orElse(() => Config.String("DOMAIN")))
  const port = yield* Config.Port("HTTPS_PORT").pipe(Config.withDefault(443))

  if (!/^[a-z0-9.-]+$/.test(domain)) return yield* Effect.fail("Invalid DOMAIN.")

  const host = domain + (port === 443 ? "" : ":" + port)
  const origin = "https://" + host
  const auth = origin + "/auth"
  const entry = () => new Entry("Personal OS", auth)

  const request = Effect.fnUntraced(function*(operation: string, body: unknown, token?: Redacted.Redacted<string>) {
    const response = yield* Effect.tryPromise({
      try: (signal) => fetch(origin + "/identity/" + operation, {
        method: "POST",
        signal,
        redirect: "error",
        headers: {
          "content-type": "application/json",
          ...(token ? { Authorization: "Bearer " + Redacted.value(token) } : {})
        },
        body: JSON.stringify(body)
      }),
      catch: () => "Cannot reach " + auth
    }).pipe(Effect.timeout("15 seconds"), Effect.mapError(() => "Cannot reach " + auth))

    if (response.status === 401) return yield* Effect.fail("Denied. Check device approval or sign in again.")
    if (!response.ok) return yield* Effect.fail("Service returned HTTP " + response.status)

    return yield* Effect.tryPromise({
      try: () => response.json() as Promise<unknown>,
      catch: () => "Invalid service response."
    })
  })

  const login = Effect.gen(function*() {
    const challenge = yield* request("pair", {
      app: "system",
      kind: "terminal",
      label: "workspace CLI",
      actions: ["inspect"]
    }).pipe(Effect.flatMap(pair))

    yield* Console.error("Open " + auth + " → Pair a device → " + challenge.code)

    while (true) {
      yield* Effect.sleep("6 seconds")
      const result = yield* request("poll", { poll: challenge.poll }).pipe(Effect.flatMap(poll))

      if (result.status === "approved") {
        yield* credential(() => entry().setPassword(result.token))

        return { paired: true }
      }
    }
  }).pipe(
    Effect.timeout("10 minutes"),
    Effect.mapError((error) => typeof error === "string" ? error : "Pairing expired or unavailable.")
  )

  const read = Effect.fnUntraced(function*(command: string) {
    const secret = yield* credential(() => entry().getPassword())
    if (!secret) return yield* Effect.fail("Run personal-os login first.")

    const result = yield* request("terminal", { command }, Redacted.make(secret))

    if (command === "logout") yield* credential(() => entry().deleteCredential())

    return result
  })

  const doctor = Effect.gen(function*() {
    for (const url of [auth, "https://api." + host + "/health/ready"]) {
      const response = yield* Effect.tryPromise((signal) => fetch(url, { signal, redirect: "error" })).pipe(
        Effect.timeout("5 seconds"),
        Effect.mapError(() => "Unavailable: " + url)
      )
      if (!response.ok) return yield* Effect.fail("Unhealthy: " + url + " (HTTP " + response.status + ")")
    }

    return { host, ready: true }
  })

  return { auth, login, read, doctor }
})
