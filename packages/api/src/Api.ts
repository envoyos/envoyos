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
import { conflict, unauthorized, uuid } from "./Contract.ts"

const requestId = { requestId: Schema.String }
const failures = [
  Schema.TaggedStruct("PayloadTooLarge", requestId).annotate({ httpApiStatus: 413 }),
  Schema.TaggedStruct("RateLimited", requestId).annotate({ httpApiStatus: 429 }),
  Schema.TaggedStruct("Unavailable", requestId).annotate({ httpApiStatus: 503 })
] as const
const protectedErrors = [unauthorized, ...failures] as const

const sessionEndpoint = HttpApiEndpoint.get("session", "/session", {
  success: Schema.Struct({
    actor: Schema.Struct({ id: Schema.String, kind: Schema.Literals(["owner", "guest"]), fresh: Schema.Boolean }),
    csrf: Schema.String
  }),
  error: protectedErrors
}).annotate(OpenApi.Summary, "Read the current app session and CSRF proof")

/**
 * Application sessions without fixture read or write endpoints.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const sessionGroup = <const Id extends string>(id: Id) => HttpApiGroup.make(id).add(sessionEndpoint)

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
  "Owner access is required. Sign in through /system/login."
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
    sessionEndpoint,
    HttpApiEndpoint.get("readItem", "/items/:id", {
      params: { id: uuid },
      success: Schema.Struct({ id: Schema.String, message: Schema.String }),
      error: protectedErrors
    }).annotate(OpenApi.Summary, "Read one authorized fixture item"),
    HttpApiEndpoint.get("demo", "/demo", {
      success: Schema.Struct({
        app: Schema.String,
        environment: Schema.Literal("demo"),
        role: Schema.String,
        items: Schema.Array(Schema.Struct({ id: Schema.String, message: Schema.String }))
      }),
      error: protectedErrors
    }).annotate(OpenApi.Summary, "Read the signed-in guest's isolated demo"),
    HttpApiEndpoint.post("createItem", "/items", {
      headers: Schema.Struct({
        "x-envoyos-csrf": Schema.optionalKey(Schema.String),
        "idempotency-key": Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9._:-]{1,128}$/))
      }),
      payload: Schema.Struct({
        id: uuid,
        message: Schema.String.check(Schema.isMaxLength(256), Schema.isPattern(/\S/))
      }),
      success: Schema.Struct({ id: uuid }),
      error: [...protectedErrors, conflict]
    }).annotate(OpenApi.Summary, "Create a local fixture item once per idempotency key")
  ).middleware(HttpApiMiddleware.ProblemDetails)

/**
 * Identity commands accepted on the authentication and share hosts.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const identity = HttpApiGroup.make("identity").add(
  HttpApiEndpoint.post("command", "/identity/:operation", {
    params: {
      operation: Schema.Literals([
        "begin",
        "finish",
        "codes",
        "logout",
        "sessions",
        "terminate",
        "audit",
        "passkeys",
        "passkey-remove",
        "shares",
        "uploads",
        "vault",
        "vault-rotate",
        "vault-resume",
        "terminal",
        "binding-revoke",
        "pair",
        "poll",
        "inspect",
        "approve",
        "devices",
        "rotate",
        "revoke",
        "invite",
        "email-invite",
        "verify-invite",
        "claim",
        "confirm",
        "invitations",
        "cancel",
        "reset",
        "disable",
        "demo",
        "share-create",
        "share-revoke",
        "share-redeem",
        "share-access"
      ])
    },
    payload: Schema.Record(Schema.String, Schema.Unknown),
    success: Schema.Unknown,
    error: protectedErrors
  }).annotate(OpenApi.Summary, "Manage passkeys, sessions, devices, invitations and shares")
).annotate(
  OpenApi.Description,
  "Use the auth origin for administration and the share origin for redemption and access. Send JSON from the same origin. Pair and poll also accept non-browser clients."
)
