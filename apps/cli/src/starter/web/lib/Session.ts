/**
 * The generated `web/src/lib/session.ts`: read the installed session and notice when it changes or ends.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `lib/session.ts`.
 * @internal
 */
export const session = `import { BrowserSession } from "@envoyos/sdk/Installation"
import { Effect, Schema, Stream } from "effect"
import { HttpClient } from "effect/http"

// The longest delay a browser timer accepts.
const longestTimer = 2147483647

export const readSession = Effect.gen(function*() {
  const response = yield* HttpClient.get(location.origin + "/auth/session")
  if (response.status === 401) {
    location.replace("/auth/login")

    return yield* Effect.never
  }

  return yield* Schema.decodeUnknownEffect(BrowserSession)(yield* response.json)
})

const same = (previous: typeof BrowserSession.Type, current: typeof BrowserSession.Type) =>
  current.actor.id === previous.actor.id && current.csrf === previous.csrf &&
  current.grant?.id === previous.grant?.id && current.grant?.revision === previous.grant?.revision

// Check again on focus, when the page returns from the cache, every 15 seconds for guests and when the grant ends.
// A changed session reloads the page. A session that cannot be read closes the app.
export const watchSession = (initial: typeof BrowserSession.Type, close: () => void) => {
  const remaining = initial.grant ? initial.grant.expires - Date.now() : Infinity
  const triggers = [
    Stream.fromEventListener(window, "focus"),
    Stream.fromEventListener(window, "pageshow"),
    ...initial.actor.kind === "guest" ? [Stream.tick("15 seconds")] : [],
    ...remaining <= longestTimer ? [Stream.fromEffect(Effect.sleep(Math.max(0, remaining)))] : []
  ]
  const check = readSession.pipe(
    Effect.flatMap((current) => same(initial, current) ? Effect.void : Effect.sync(() => location.reload())),
    Effect.catch(() => Effect.sync(close))
  )

  return Stream.mergeAll(triggers, { concurrency: "unbounded" }).pipe(Stream.runForEach(() => check))
}
`
