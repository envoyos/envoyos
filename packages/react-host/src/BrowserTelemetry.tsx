/**
 * Start browser telemetry for a signed-in Console or Home, or a Share recipient, after the app has mounted.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomMount } from "@effect/atom-react"
import { httpRuntime } from "@envoyos/react/Runtime"
import * as CaughtErrors from "@envoyos/telemetry-browser/CaughtErrors"
import { Data, Effect } from "effect"
import { useMemo } from "react"

// The telemetry chunk did not load, for example a stale chunk after a deploy. The page then reports nothing.
class TelemetryUnavailable extends Data.TaggedError("TelemetryUnavailable")<{ readonly cause: unknown }> {}

/**
 * Report page performance, errors and the API request histograms to `origin + prefix + "/telemetry/browser"`. The
 * prefix defaults to the system endpoint. Share recipients have no session: they pass no `csrf` and an empty prefix.
 * Errors an error boundary caught are reported when the root passes `CaughtErrors.onCaughtError`. The telemetry code loads
 * with a dynamic import, so it stays off the landing. A failed import fails the telemetry atom and reports nothing. Render it only in live mode: preview
 * never reports. A new session proof or release restarts it, and unmounting stops it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BrowserTelemetry(
  { origin, csrf, revision, prefix = "/system" }: {
    origin: string
    csrf?: string | undefined
    revision: string
    prefix?: string
  }
) {
  const telemetry = useMemo(
    () =>
      httpRuntime.atom(Effect.gen(function*() {
        const [{ install }, { page }] = yield* Effect.tryPromise({
          try: () =>
            Promise.all([
              import("@envoyos/telemetry-browser/BrowserTelemetry"),
              import("@envoyos/telemetry-browser/Requests")
            ]),
          catch: (cause) => new TelemetryUnavailable({ cause })
        })

        yield* install(new URL(origin + prefix), revision, Effect.succeed({ csrf }), page, CaughtErrors.page)
        return yield* Effect.never
      })),
    [csrf, origin, prefix, revision]
  )

  useAtomMount(telemetry)

  return null
}
