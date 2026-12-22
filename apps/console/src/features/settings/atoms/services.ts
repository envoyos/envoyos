/**
 * The shared service checks the Services page lists.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Schema } from "effect"

const Check = Schema.Struct({
  name: Schema.String,
  provider: Schema.String,
  status: Schema.String,
  detail: Schema.String,
  apps: Schema.Array(Schema.String),
  lastSuccess: Schema.NullOr(Schema.Int)
})

/**
 * One shared service check.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ServiceCheck = typeof Check.Type

/**
 * One check per shared service: its provider, status and the apps that use it. A host configuration change
 * invalidates it, because applying settings reruns the checks.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const infrastructureAtom = EnvoyosApiClient.query("workspaceMaintenance", "infrastructure", {
  reactivityKeys: queryKeys.settings.detail("services"),
  timeToLive: "1 minute"
})
