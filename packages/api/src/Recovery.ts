/**
 * Owner API for recovery evidence and for resuming credentials after a restore. Restoring itself stays offline.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Recovery from "@envoyos/protocol/Recovery"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { operationErrors as error } from "./Contract.ts"
import { FreshSignIn, OwnerSession } from "./Security.ts"

/**
 * Read backup reports without opening a restore surface on the network. After a restore, list the services whose
 * credentials stay suspended and resume one service at a time with the count the owner reviewed. A resume fails
 * `Missing` when nothing is suspended and `Conflict` when the count changed since the review.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const recovery = HttpApiGroup.make("recovery").add(
  HttpApiEndpoint.get("status", "/system/recovery/status", { success: Recovery.recoverySummary, error }).annotate(
    OpenApi.Summary,
    "Read the current recovery status"
  ),
  HttpApiEndpoint.get("suspended", "/system/recovery/credentials", {
    success: Schema.Array(Recovery.SuspendedService),
    error
  }).annotate(OpenApi.Summary, "List services whose credentials a restore left suspended"),
  HttpApiEndpoint.post("resume", "/system/recovery/credentials/resume", {
    payload: Recovery.ServiceResume,
    success: Recovery.ServiceResumed,
    error
  }).middleware(FreshSignIn).annotate(OpenApi.Summary, "Resume the reviewed suspended credentials of one service")
).middleware(OwnerSession)
