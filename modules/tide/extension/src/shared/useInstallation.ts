/**
 * Read the paired host's public identity without a device token or cookies.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Fiber, Schema } from "effect"
import { useEffect, useState } from "react"

const installation = Schema.Struct({
  name: Schema.String,
  apps: Schema.Struct({ tide: Schema.Struct({ name: Schema.String, origin: Schema.String }) })
})

const load = Effect.fnUntraced(function*(server: string) {
  const api = yield* Effect.try(() => new URL(server))
  const response = yield* Effect.tryPromise((signal) =>
    fetch(new URL("/public/installation.json", api), { credentials: "omit", redirect: "error", signal })
  )

  if (!response.ok) return yield* Effect.fail("No public installation")

  const result = yield* Schema.decodeUnknownEffect(installation)(yield* Effect.tryPromise(() => response.json()))
  const app = yield* Effect.try(() => new URL(result.apps.tide.origin))

  if (
    api.protocol !== app.protocol || api.port !== app.port || !api.hostname.startsWith("api.") ||
    !app.hostname.endsWith(api.hostname.slice(3)) || app.hostname.split(".").length !== api.hostname.split(".").length
  ) {
    return yield* Effect.fail("Unexpected product host")
  }

  return { server, name: result.name, app: result.apps.tide.name, origin: app.origin }
})

/** @internal */
export function useInstallation(server: string | null) {
  const [identity, setIdentity] = useState<Effect.Success<ReturnType<typeof load>>>()

  useEffect(() => {
    if (!server) return

    const fiber = Effect.runFork(
      load(server).pipe(Effect.match({
        onSuccess: setIdentity,
        onFailure: () => setIdentity(undefined)
      }))
    )

    return () => {
      Effect.runFork(Fiber.interrupt(fiber))
    }
  }, [server])

  return identity?.server === server ? identity : undefined
}
