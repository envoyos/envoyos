/**
 * The jobs installed apps registered.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect, Schema } from "effect"

import { previewQuery, previewView } from "../../../atoms/preview.ts"
import { Job } from "../model/job.ts"

const decodeJobs = Schema.decodeUnknownEffect(Schema.Array(Job))

/**
 * Every registered job.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const jobsAtom = previewQuery<ReadonlyArray<Job>, unknown>(
  EnvoyosApiClient.query("execution", "jobs", { reactivityKeys: queryKeys.jobs.list, timeToLive: "5 minutes" }),
  (preview, get) => preview.list(previewView("workflows"), get).pipe(Effect.flatMap(decodeJobs))
)
