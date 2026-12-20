/**
 * Public HTTP contracts shared by the EnvoyOS server and browser clients.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Application } from "@envoyos/protocol/Application"
import * as Session from "@envoyos/sdk/Session"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as OpenApi from "effect/http-api/OpenApi"
import * as Schema from "effect/Schema"

import { operationErrors } from "./Contract.ts"
import { MemberSession, OwnerSession, Surface } from "./Security.ts"

/**
 * Mounts the session endpoint for one app behind `MemberSession`, so the app's session cookie must be valid and a
 * guest without a grant for the app fails `Forbidden` instead of losing the session.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const sessionGroup = <const Id extends string>(id: Id) =>
  Session.sessionGroup(id).middleware(MemberSession).annotate(Surface, id)

/**
 * Discovery requires the owner.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const system = HttpApiGroup.make("system").add(
  HttpApiEndpoint.get("status", "/status", {
    success: Schema.Struct({
      version: Schema.String,
      revision: Schema.String,
      ready: Schema.Boolean,
      capabilities: Schema.Array(Schema.String)
    }),
    error: operationErrors
  }).annotate(OpenApi.Summary, "Read the current release and capabilities"),
  HttpApiEndpoint.get("applications", "/applications", {
    success: Schema.Array(Application),
    error: operationErrors
  }).annotate(OpenApi.Summary, "List applications available to the owner"),
  HttpApiEndpoint.get("application", "/applications/:id", {
    params: { id: Schema.String },
    success: Application,
    error: operationErrors
  }).annotate(OpenApi.Summary, "Look up one application")
).middleware(OwnerSession).prefix("/system").annotate(
  OpenApi.Description,
  "Owner access is required. Sign in through /system/login."
)
