/**
 * The jobs Core and the active apps declare.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"

/**
 * Every registered job.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const jobsAtom = EnvoyosApiClient.query("execution", "jobs", {
  reactivityKeys: queryKeys.jobs.list,
  timeToLive: "5 minutes"
})
