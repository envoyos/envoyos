/**
 * Public HTTP contracts shared by the EnvoyOS server and browser clients.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Application } from "@envoyos/protocol/Application"
import { Conflict, Forbidden, Invalid, Missing, Unauthorized } from "@envoyos/sdk/Errors"
import * as Session from "@envoyos/sdk/Session"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as OpenApi from "effect/http-api/OpenApi"
import * as Schema from "effect/Schema"

import { ingressErrors, operationErrors, uuid } from "./Contract.ts"
import { MemberSession, OwnerSession, Public, Surface } from "./Security.ts"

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

const message = Schema.String.check(Schema.isMaxLength(256), Schema.isPattern(/\S/))

const item = Schema.Struct({ id: Schema.String, message: Schema.String })

// Item reads and writes accept a paired device's scoped bearer as well as the app session, so the handler
// authorizes both forms inside the record transaction instead of a session middleware.
const deviceOrSession =
  "Send a paired device's scoped bearer token, or the __Host-<app> session cookie with x-csrf on POST. The handler checks either inside the record transaction."

/**
 * Each enabled fixture mounts this group at its own prefix. The client chooses the prefix at the browser boundary.
 * `example` and `echo` are public. The other endpoints read the fixture's session cookie and admit the owner and
 * guests with a grant for the fixture.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const exampleGroup = <const Id extends string>(id: Id) =>
  HttpApiGroup.make(id).add(
    HttpApiEndpoint.get("example", "/example", {
      success: Schema.Struct({ id: Schema.String, name: Schema.String, revision: Schema.String }),
      error: ingressErrors
    }).middleware(Public).annotate(OpenApi.Summary, "Identify the application and revision"),
    HttpApiEndpoint.post("echo", "/example", {
      payload: Schema.Struct({ message }),
      success: Schema.Struct({ id: Schema.String, message: Schema.String }),
      error: ingressErrors
    }).middleware(Public).annotate(OpenApi.Summary, "Echo a nonblank message of up to 256 characters"),
    Session.sessionEndpoint.middleware(MemberSession),
    HttpApiEndpoint.get("readItem", "/items/:id", {
      params: { id: uuid },
      success: item,
      error: [...ingressErrors, Unauthorized, Forbidden, Missing]
    }).middleware(Public).annotate(OpenApi.Summary, "Read one authorized fixture item").annotate(
      OpenApi.Description,
      deviceOrSession
    ),
    HttpApiEndpoint.get("demo", "/demo", {
      success: Schema.Struct({
        app: Schema.String,
        environment: Schema.Literal("demo"),
        role: Schema.String,
        items: Schema.Array(item)
      }),
      error: ingressErrors
    }).middleware(MemberSession).annotate(OpenApi.Summary, "Read the signed-in guest's isolated demo"),
    HttpApiEndpoint.post("createItem", "/items", {
      headers: Schema.Struct({
        "x-csrf": Schema.optionalKey(Schema.String),
        "idempotency-key": Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9._:-]{1,128}$/))
      }),
      payload: Schema.Struct({ id: uuid, message }),
      success: Schema.Struct({ id: uuid }),
      error: [...ingressErrors, Invalid, Unauthorized, Forbidden, Missing, Conflict]
    }).middleware(Public).annotate(OpenApi.Summary, "Create a local fixture item once per idempotency key").annotate(
      OpenApi.Description,
      deviceOrSession
    )
  ).annotate(Surface, id).annotate(
    OpenApi.Description,
    "Send the __Host-" + id + " session cookie, and x-csrf on POST."
  )
