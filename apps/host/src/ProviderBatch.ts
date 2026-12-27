/**
 * Tests a batch of provider settings on the server. A failed provider never blocks the others.
 * @stability unstable
 * @since 0.0.1
 */
import {
  BatchOutcome,
  type ConfigurationRequest,
  type ProviderBatch,
  type ProviderResult
} from "@envoyos/protocol/HostProviders"
import { Effect, Schema } from "effect"

import type { OperatorHost } from "./AppOperator.ts"
import { docker } from "./Docker.ts"
import { HostStateInvalid, HostUsage } from "./HostError.ts"
import { proveRoutes } from "./RouteProof.ts"

type Results = ReadonlyArray<typeof ProviderResult.Type>

const unrouted: typeof ProviderResult.Type = {
  provider: "telegram",
  status: "failed",
  reason: "Route",
  message: "Telegram needs the public API address, which does not answer over HTTPS. Check its DNS record and proxy."
}

/**
 * Run the server's provider check with a request on standard input and return what it prints.
 * @internal
 */
export const checkProviders = Effect.fnUntraced(function*(server: string, request: typeof ConfigurationRequest.Type) {
  return yield* docker(
    ["exec", "-i", server, "node", "apps/server/bundle/ProviderProbe.js"],
    { input: JSON.stringify(request), timeout: "2 minutes" }
  ).pipe(
    Effect.mapError(() =>
      new HostUsage({ message: "Validation failed. Check the settings, credentials and provider permissions." })
    )
  )
})

/**
 * Test each change and return one result per provider with the sealed settings of those that passed.
 * @internal
 */
export const testBatch = Effect.fnUntraced(function*(
  host: OperatorHost,
  request: typeof ConfigurationRequest.Type,
  edit: typeof ProviderBatch.Type
) {
  const telegram = edit.changes.some((change) => change.provider === "telegram")
  const routed = !telegram || (yield* Effect.result(proveRoutes(host, ["api." + host.domain])))._tag === "Success"
  const changes = routed ? edit.changes : edit.changes.filter((change) => change.provider !== "telegram")
  const blocked = routed ? [] : [unrouted]
  if (!changes.length) return { results: blocked, file: null }

  const output = yield* checkProviders(host.server, { ...request, edit: { ...edit, changes } })
  const outcome = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(BatchOutcome))(output).pipe(
    Effect.mapError(() => new HostStateInvalid({ message: "The server returned unreadable provider settings." }))
  )

  return { results: [...outcome.results, ...blocked], file: outcome.file }
})

/**
 * The results after the server failed to start with the new settings and the previous ones were restored.
 * @internal
 */
export const restored = (results: Results): Results =>
  results.map((result) =>
    result.status === "failed" ? result : {
      provider: result.provider,
      status: "failed",
      reason: "Restart",
      message: "The server did not start with this setting. The previous settings were restored."
    }
  )

/**
 * One line that says how many providers were saved.
 * @internal
 */
export const summarize = (results: Results) => {
  const applied = results.filter((result) => result.status === "applied").length

  return applied === results.length ? "Completed" : "Saved " + applied + " of " + results.length + " settings."
}
