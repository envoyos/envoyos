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

import { apiOrigin, consoleOrigin, resolveOrigin } from "./Contexts.ts"
import { credential } from "./Credential.ts"
import { CliDenied, CliPrecondition, CliUnavailable, CliUsage } from "./Failure.ts"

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

  // One keychain lookup per command, even while logs --follow polls.
  const secret = yield* Effect.cached(credentials.read)

  const client = (token?: Redacted.Redacted<string>) =>
    HttpApiClient.fromGroup(identityDevice, {
      baseUrl: origin,
      transformClient: (client) =>
        token ? HttpClient.mapRequest(client, HttpClientRequest.bearerToken(Redacted.value(token))) : client
    }).pipe(Effect.provide(FetchHttpClient.layer))

  // `missing` says what a Missing answer means for this call, since the server sends no detail.
  const send = <A, E extends { readonly _tag: string }>(
    effect: Effect.Effect<A, E>,
    missing = { message: "The service has no such record.", next: "Check the ID and try again." }
  ) =>
    effect.pipe(
      Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
      Effect.timeout("15 seconds"),
      Effect.mapError((error) => {
        switch (error._tag) {
          case "Unauthorized":
          case "Forbidden":
            return new CliDenied({
              message: "The installation refused this terminal.",
              next: "Pair this device again with envoyos login."
            })
          case "RateLimited":
            return new CliUnavailable({ message: "Too many requests. Wait a minute and try again.", url: auth })
          case "Unavailable":
            return new CliUnavailable({ message: "The service is busy. Try again in a moment.", url: auth })
          case "Missing":
            return new CliPrecondition(missing)
          case "HttpClientError":
          case "TimeoutError":
            return new CliUnavailable({ message: "Cannot reach " + auth + ".", url: auth })
          default:
            return new CliUnavailable({ message: "The service refused the request (" + error._tag + ").", url: auth })
        }
      })
    )

  const terminal = (command: unknown, token: Redacted.Redacted<string>) =>
    Schema.decodeUnknownEffect(TerminalCommand)(command).pipe(
      Effect.mapError(() => new CliUsage({ message: "Unknown command." })),
      Effect.flatMap((payload) => send(Effect.flatMap(client(token), (api) => api.terminal({ payload }))))
    )

  const login = Effect.gen(function*() {
    const api = yield* client()
    const challenge = yield* send(
      api.pair({ payload: { app: "system", kind: "terminal", label: "EnvoyOS CLI", actions: ["inspect"] } })
    )

    yield* Console.error("Open " + auth + ", choose Pair a device and enter " + challenge.code + ".")

    while (true) {
      yield* Effect.sleep("6 seconds")
      const result = yield* send(
        api.poll({ payload: { poll: challenge.poll } }),
        { message: "The pairing code expired or was already used.", next: "Run envoyos login again." }
      )

      if (result.status === "approved") {
        yield* credentials.save(result.token).pipe(
          Effect.catch((error) =>
            terminal({ command: "logout" }, Redacted.make(result.token)).pipe(
              Effect.mapError(() =>
                new CliPrecondition({ message: error.message, next: "Revoke the new terminal in Console." })
              ),
              Effect.flatMap(() => Effect.fail(error))
            )
          )
        )

        return { paired: true, origin }
      }
    }
  }).pipe(
    Effect.timeout("10 minutes"),
    Effect.catchTag(
      "TimeoutError",
      () => Effect.fail(new CliPrecondition({ message: "Pairing expired.", next: "Run envoyos login again." }))
    )
  )

  const read = Effect.fnUntraced(function*<Command extends typeof TerminalSubcommand.Type>(
    command: Command,
    options: object = {}
  ) {
    const snapshot = yield* terminal({ command, options }, yield* secret)

    if (snapshot.command !== command) {
      return yield* new CliUnavailable({ message: "The installation answered a different command.", url: auth })
    }

    // The check above pins the union member; TypeScript cannot narrow a union by a generic literal.
    return snapshot.data as Extract<typeof TerminalSnapshot.Type, { readonly command: Command }>["data"]
  })

  // A 401 means the server already revoked the token, so the local copy is useless. Any other failure keeps it, so
  // the owner can retry the revoke.
  const logout = Effect.gen(function*() {
    const token = yield* secret

    const revoked = yield* terminal({ command: "logout" }, token).pipe(
      Effect.as(true),
      Effect.catchTag("CliDenied", () => Effect.succeed(false))
    )

    yield* credentials.remove

    return revoked
      ? { removed: true }
      : { removed: true, note: "Removed the local credential. The server had already revoked it." }
  })

  const check = (url: string) =>
    Effect.gen(function*() {
      const client = yield* HttpClient.HttpClient
      const response = yield* client.get(url)
      if (response.status < 200 || response.status > 299) {
        return yield* new CliUnavailable({ message: url + " answered HTTP " + response.status + ".", url })
      }

      return yield* response.text
    }).pipe(
      Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
      Effect.timeout("5 seconds"),
      Effect.catchTags({
        HttpClientError: () => Effect.fail(new CliUnavailable({ message: "Cannot reach " + url + ".", url })),
        TimeoutError: () => Effect.fail(new CliUnavailable({ message: "Cannot reach " + url + ".", url }))
      }),
      Effect.provide(FetchHttpClient.layer)
    )

  const doctor = Effect.gen(function*() {
    const html = yield* check(auth)
    const api = apiOrigin(origin, html)
    yield* check(api + "/health/ready")

    return { host, ready: true }
  })

  // Owner changes to access happen in Console, so the CLI links to the page that makes them.
  const consolePage = Effect.fnUntraced(function*(path: string) {
    const console = consoleOrigin(origin, yield* check(auth))
    if (!console) {
      return yield* new CliUnavailable({ message: "The installation did not name its Console.", url: auth })
    }

    return console + path
  })

  return { auth, login, read, logout, doctor, consolePage }
})
