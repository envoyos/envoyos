/**
 * Read-only owner API for recovery evidence. Privileged mutations stay offline.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Recovery from "@envoyos/protocol/Recovery"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { operationErrors as error } from "./Contract.ts"
import { OwnerSession } from "./Security.ts"

/**
 * Read backup reports without opening a restore surface on the network.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const recovery = HttpApiGroup.make("recovery").add(
  HttpApiEndpoint.get("status", "/system/recovery/status", { success: Recovery.recoverySummary, error }).annotate(
    OpenApi.Summary,
    "Read the current recovery status"
  )
).middleware(OwnerSession)
