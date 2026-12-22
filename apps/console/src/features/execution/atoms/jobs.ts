/**
 * The jobs installed apps registered.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { AsyncResult, Atom } from "effect/reactivity"

import type { Job } from "../model/job.ts"

/**
 * Every registered job.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const jobsAtom: Atom.Atom<AsyncResult.AsyncResult<ReadonlyArray<Job>, unknown>> = EnvoyosApiClient.query(
  "execution",
  "jobs",
  { reactivityKeys: queryKeys.jobs.list, timeToLive: "5 minutes" }
)
