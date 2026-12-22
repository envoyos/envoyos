/**
 * Ping an owner's external uptime monitor after each host check that finds nothing wrong. The monitor alerts on
 * silence, so a stopped host, agent, Core or PostgreSQL still reaches the owner when Core's inbox cannot.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Incident } from "@envoyos/protocol/DiagnosticsHost"
import { Config, Effect, Redacted } from "effect"
import { HttpClient } from "effect/http"

import { HostUsage } from "./HostError.ts"

/**
 * The `OS_HEARTBEAT_URL` push URL, or undefined when the owner has not set one. The URL is the monitor's only
 * credential, so it stays redacted and never appears in errors or logs.
 * @internal
 */
export const heartbeatUrl = Effect.gen(function*() {
  const value = yield* Config.Redacted("OS_HEARTBEAT_URL").pipe(Config.withDefault(Redacted.make("")))
  const url = Redacted.value(value)
  if (!url) return undefined
  if (!URL.canParse(url) || new URL(url).protocol !== "https:") {
    return yield* new HostUsage({ message: "OS_HEARTBEAT_URL must be an HTTPS URL." })
  }

  return value
})

/**
 * Ping the monitor when no incident is open. Reports whether the monitor accepted the ping. A failed ping is logged
 * and not retried: the monitor already treats the missing ping as an outage.
 * @internal
 */
export const sendHeartbeat = Effect.fnUntraced(function*(
  url: Redacted.Redacted<string>,
  incidents: ReadonlyArray<typeof Incident.Type>
) {
  if (incidents.some((item) => item.resolved === null)) return false

  const client = HttpClient.filterStatusOk(yield* HttpClient.HttpClient)
  const sent = yield* client.get(Redacted.value(url)).pipe(Effect.timeout("10 seconds"), Effect.isSuccess)
  if (!sent) yield* Effect.logWarning("Heartbeat ping failed. Check OS_HEARTBEAT_URL and outbound HTTPS.")

  return sent
})
