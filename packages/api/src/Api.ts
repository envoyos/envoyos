/**
 * Public HTTP contracts shared by the EnvoyOS server and browser clients.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Application } from "@envoyos/protocol/Application"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"
import * as OpenApi from "effect/http-api/OpenApi"
import * as Schema from "effect/Schema"

const requestId = { requestId: Schema.String }
const failures = [
  Schema.TaggedStruct("PayloadTooLarge", requestId).annotate({ httpApiStatus: 413 }),
  Schema.TaggedStruct("RateLimited", requestId).annotate({ httpApiStatus: 429 }),
  Schema.TaggedStruct("Unavailable", requestId).annotate({ httpApiStatus: 503 })
] as const
const protectedErrors = [Schema.TaggedStruct("Unauthorized", {}).annotate({ httpApiStatus: 401 }), ...failures] as const

/**
 * Discovery requires the owner. Until sign-in is available, these operations always return 401.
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
    error: protectedErrors
  }).annotate(OpenApi.Summary, "Read the current release and capabilities"),
  HttpApiEndpoint.get("applications", "/applications", {
    success: Schema.Array(Application),
    error: protectedErrors
  }).annotate(OpenApi.Summary, "List applications available to the owner"),
  HttpApiEndpoint.get("application", "/applications/:id", {
    params: { id: Schema.String },
    success: Application,
    error: protectedErrors
  }).annotate(OpenApi.Summary, "Look up one application")
).prefix("/system").annotate(
  OpenApi.Description,
  "Owner access is required. These requests return 401 until sign-in is enabled."
)

/**
 * Each enabled fixture mounts this group at its own prefix. The client chooses the prefix at the browser boundary.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const exampleGroup = <const Id extends string>(id: Id) =>
  HttpApiGroup.make(id).add(
    HttpApiEndpoint.get("example", "/example", {
      success: Schema.Struct({ id: Schema.String, name: Schema.String, revision: Schema.String }),
      error: failures
    }).annotate(OpenApi.Summary, "Identify the application and revision"),
    HttpApiEndpoint.post("echo", "/example", {
      payload: Schema.Struct({ message: Schema.String.check(Schema.isMaxLength(256), Schema.isPattern(/\S/)) }),
      success: Schema.Struct({ id: Schema.String, message: Schema.String }),
      error: failures
    }).annotate(OpenApi.Summary, "Echo a nonblank message of up to 256 characters"),
    HttpApiEndpoint.post("createItem", "/items", {
      headers: Schema.Struct({ "idempotency-key": Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9._:-]{1,128}$/)) }),
      payload: Schema.Struct({
        id: Schema.String.check(Schema.isUUID()),
        message: Schema.String.check(Schema.isMaxLength(256), Schema.isPattern(/\S/))
      }),
      success: Schema.Struct({ id: Schema.String.check(Schema.isUUID()) }),
      error: [...protectedErrors, Schema.TaggedStruct("Conflict", {}).annotate({ httpApiStatus: 409 })]
    }).annotate(OpenApi.Summary, "Create a local fixture item once per idempotency key")
  ).middleware(HttpApiMiddleware.ProblemDetails)
