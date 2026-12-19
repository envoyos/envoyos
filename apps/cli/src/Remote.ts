/**
 * Terminal credentials are scoped to the exact HTTPS installation in the OS keychain.
 * @stability unstable
 * @since 0.0.1
 */
import { Console, Effect, Redacted, Schema } from "effect"

import { apiOrigin, resolveOrigin } from "./Contexts.ts"
import { credential } from "./Credential.ts"

const pair = Schema.decodeUnknownEffect(Schema.Struct({ code: Schema.String, poll: Schema.String }))
const poll = Schema.decodeUnknownEffect(Schema.Union([
  Schema.Struct({ status: Schema.Literal("pending") }),
  Schema.Struct({ status: Schema.Literal("approved"), token: Schema.String })
]))

const denied = "Denied. Check device approval or sign in again."

/**
 * Validate the deployment before retrieving a bearer credential. Never follow redirects.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const remote = Effect.fnUntraced(function*(context: string, input = "") {
  const origin = yield* resolveOrigin(context, input)
  const host = new URL(origin).host
  const auth = origin + "/auth"
  const credentials = credential(auth)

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

    if (response.status === 401) return yield* Effect.fail(denied)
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
      label: "EnvoyOS CLI",
      actions: ["inspect"]
    }).pipe(Effect.flatMap(pair))

    yield* Console.error("Open " + auth + " → Pair a device → " + challenge.code)

    while (true) {
      yield* Effect.sleep("6 seconds")
      const result = yield* request("poll", { poll: challenge.poll }).pipe(Effect.flatMap(poll))

      if (result.status === "approved") {
        yield* credentials.save(result.token).pipe(
          Effect.catch((error) =>
            request("terminal", { command: "logout" }, Redacted.make(result.token)).pipe(
              Effect.mapError(() => error + " Revoke the new terminal in Console."),
              Effect.flatMap(() => Effect.fail(error))
            )
          )
        )

        return { paired: true, origin }
      }
    }
  }).pipe(
    Effect.timeout("10 minutes"),
    Effect.mapError((error) => typeof error === "string" ? error : "Pairing expired or unavailable.")
  )

  const read = Effect.fnUntraced(function*(command: string, options: object = {}) {
    const secret = yield* credentials.read

    return yield* request("terminal", { command, options }, secret)
  })

  // A 401 means the server already revoked the token, so the local copy is useless. Any other failure keeps it, so
  // the owner can retry the revoke.
  const logout = Effect.gen(function*() {
    const secret = yield* credentials.read

    const revoked = yield* request("terminal", { command: "logout" }, secret).pipe(
      Effect.as(true),
      Effect.catchIf((error) => error === denied, () => Effect.succeed(false))
    )

    yield* credentials.remove

    return revoked
      ? { removed: true }
      : { removed: true, note: "Removed the local credential. The server had already revoked it." }
  })

  const doctor = Effect.gen(function*() {
    const check = Effect.fnUntraced(function*(url: string) {
      const result = yield* Effect.tryPromise(async (signal) => {
        const response = await fetch(url, { signal, redirect: "error" })
        return { status: response.status, ok: response.ok, body: await response.text() }
      }).pipe(Effect.timeout("5 seconds"), Effect.mapError(() => "Unavailable: " + url))
      if (!result.ok) return yield* Effect.fail("Unhealthy: " + url + " (HTTP " + result.status + ")")
      return result.body
    })
    const html = yield* check(auth)
    const api = apiOrigin(origin, html)
    yield* check(api + "/health/ready")

    return { host, ready: true }
  })

  return { auth, login, read, logout, doctor }
})
