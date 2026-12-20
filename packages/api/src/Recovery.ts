/**
 * Read-only owner API for recovery evidence. Privileged mutations stay offline.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Recovery from "@envoyos/protocol/Recovery"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { operationErrors as error, uuid } from "./Contract.ts"
import { OwnerSession } from "./Security.ts"

/**
 * Inspect checkpoint history without opening a restore surface on the network.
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
  HttpApiEndpoint.get("points", "/system/recovery/points", {
    success: Schema.Array(Recovery.point),
    error
  }).annotate(OpenApi.Summary, "List recovery points"),
  HttpApiEndpoint.get("point", "/system/recovery/points/:id", {
    params: { id: uuid },
    success: Recovery.point,
    error
  }).annotate(OpenApi.Summary, "Read one recovery point")
).middleware(OwnerSession)
