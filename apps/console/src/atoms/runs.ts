import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
/**
 * Read execution runs for the current session.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const executionRunsAtom = EnvoyosApiClient.query("execution", "runs", {
  reactivityKeys: queryKeys.runs.list
})
