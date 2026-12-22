/**
 * Start browser telemetry for a signed-in Console or Home, or a Share recipient, after the app has mounted.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomMount } from "@effect/atom-react"
import { httpRuntime } from "@envoyos/react/Runtime"
import { Effect } from "effect"
import { useMemo } from "react"

/**
 * Report page performance, errors and the API request histograms to `origin + prefix + "/telemetry/browser"`. The
 * prefix defaults to the system endpoint. Share recipients have no session: they pass no `csrf` and an empty prefix.
 * The telemetry code loads with a dynamic import, so it stays off the landing. Render it only in live mode: preview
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
        const [{ install }, { page }] = yield* Effect.promise(() =>
          Promise.all([
            import("@envoyos/telemetry-browser/BrowserTelemetry"),
            import("@envoyos/telemetry-browser/Requests")
          ])
        )

        yield* install(new URL(origin + prefix), revision, Effect.succeed({ csrf }), page)
        return yield* Effect.never
      })),
    [csrf, origin, prefix, revision]
  )

  useAtomMount(telemetry)

  return null
}
