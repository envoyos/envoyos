/**
 * Terminal credentials are scoped to the exact HTTPS installation in the OS keychain.
 * @stability unstable
 * @since 0.0.1
 */
import { identityDevice } from "@envoyos/api/Identity"
import { TerminalCommand, type TerminalSnapshot, type TerminalSubcommand } from "@envoyos/protocol/IdentityDevices"
import { Console, Effect, Redacted, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { HttpApiClient } from "effect/http-api"

import { apiOrigin, resolveOrigin } from "./Contexts.ts"
import { credential } from "./Credential.ts"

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

  const client = (token?: Redacted.Redacted<string>) =>
    HttpApiClient.fromGroup(identityDevice, {
      baseUrl: origin,
      transformClient: (client) =>
        token ? HttpClient.mapRequest(client, HttpClientRequest.bearerToken(Redacted.value(token))) : client
    }).pipe(Effect.provide(FetchHttpClient.layer))

  // `missing` names what a Missing answer means for this call, since the server sends no detail.
  const send = <A, E extends { readonly _tag: string }>(effect: Effect.Effect<A, E>, missing?: string) =>
    effect.pipe(
      Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
      Effect.timeout("15 seconds"),
      Effect.mapError((error) => {
        switch (error._tag) {
          case "Unauthorized":
          case "Forbidden":
            return denied
          case "RateLimited":
            return "Too many requests. Wait a minute and try again."
          case "Unavailable":
            return "The service is busy. Try again in a moment."
          case "Missing":
            return missing ?? "The service has no such record."
          case "HttpClientError":
          case "TimeoutError":
            return "Cannot reach " + auth
          default:
            return "The service refused the request (" + error._tag + ")."
        }
      })
    )

  const terminal = (command: unknown, token: Redacted.Redacted<string>) =>
    Schema.decodeUnknownEffect(TerminalCommand)(command).pipe(
      Effect.mapError(() => "Unknown command."),
      Effect.flatMap((payload) => send(Effect.flatMap(client(token), (api) => api.terminal({ payload }))))
    )

  const login = Effect.gen(function*() {
    const api = yield* client()
    const challenge = yield* send(
      api.pair({ payload: { app: "system", kind: "terminal", label: "EnvoyOS CLI", actions: ["inspect"] } })
    )

    yield* Console.error("Open " + auth + " → Pair a device → " + challenge.code)

    while (true) {
      yield* Effect.sleep("6 seconds")
      const result = yield* send(
        api.poll({ payload: { poll: challenge.poll } }),
        "The pairing code expired or was already used. Run envoyos login again."
      )

      if (result.status === "approved") {
        yield* credentials.save(result.token).pipe(
          Effect.catch((error) =>
            terminal({ command: "logout" }, Redacted.make(result.token)).pipe(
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

  const read = Effect.fnUntraced(function*<Command extends typeof TerminalSubcommand.Type>(
    command: Command,
    options: object = {}
  ) {
    const secret = yield* credentials.read
    const snapshot = yield* terminal({ command, options }, secret)

    if (snapshot.command !== command) return yield* Effect.fail("The service answered a different command.")

    // The check above pins the union member; TypeScript cannot narrow a union by a generic literal.
    return snapshot.data as Extract<typeof TerminalSnapshot.Type, { readonly command: Command }>["data"]
  })

  // A 401 means the server already revoked the token, so the local copy is useless. Any other failure keeps it, so
  // the owner can retry the revoke.
  const logout = Effect.gen(function*() {
    const secret = yield* credentials.read

    const revoked = yield* terminal({ command: "logout" }, secret).pipe(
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
