/**
 * The personal summary excludes operator records and session proofs.
 * @stability unstable
 * @since 0.0.1
 */
import { Desktop } from "@envoyos/sdk/Application"
import { capability } from "@envoyos/sdk/Capability"
import { InstallationId, RunId } from "@envoyos/sdk/Identifiers"
import { bootstrapSchema } from "@envoyos/sdk/Session"
import { Snapshot, WidgetInput } from "@envoyos/sdk/Widgets"
import { Schema, Struct } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { operationErrors, uuid } from "./Contract.ts"
import { FreshSignIn, MemberSession, OwnerSession } from "./Security.ts"

/**
 * A snapshot of recent activity for the owner. Counts stop at the most recent 12 inbox items.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SystemBootstrap = Schema.Struct({
  ...Struct.omit(
    bootstrapSchema(Schema.Struct({
      sampledAt: Schema.Int,
      latestAt: Schema.NullOr(Schema.Int),
      recent: Schema.Int,
      unread: Schema.Int
    })).fields,
    ["installation"]
  ),
  // Home and Console are not installations. The bootstrap names the platform API origin instead.
  origin: Schema.NonEmptyString,
  guestApps: Schema.optionalKey(Schema.Array(Schema.Struct({
    id: Schema.String,
    name: Schema.String,
    href: Schema.String,
    tester: Schema.Boolean,
    expires: Schema.NullOr(Schema.Int)
  })))
})

/**
 * Verified startup state for Home and Console.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SystemBootstrap = typeof SystemBootstrap.Type

/**
 * An owner change to a share or guest access, checked against the current revision where it narrows access.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AccessChange = Schema.Union([
  Schema.Struct({ action: Schema.Literals(["reset", "cancel", "revoke", "unpublish"]) }),
  Schema.Struct({ action: Schema.Literals(["confirm", "disable"]), guestId: uuid }),
  Schema.Struct({ action: Schema.Literal("narrow"), revision: Schema.Int, actions: Schema.Array(capability) })
])

const text = Schema.String
const link = Schema.Struct({
  id: text,
  name: text,
  host: text,
  icon: Schema.optionalKey(text),
  desktop: Schema.optionalKey(Desktop),
  installation: Schema.optionalKey(InstallationId),
  revision: Schema.optionalKey(Schema.Int),
  origin: Schema.optionalKey(text)
})
const item = Schema.Struct({ id: text, app: text, title: text, updated: Schema.Int, status: text })
const inventory = Schema.Literals([
  "sessions",
  "devices",
  "credentials",
  "guests",
  "shares",
  "audit",
  "storage",
  "uploads"
])

/**
 * Startup state for Home and Console. A guest may read the Home surface and only the owner the Console surface.
 * @stability unstable
 * @category contracts
 * @since 0.0.1
 */
export const dashboardBootstrap = HttpApiGroup.make("dashboardBootstrap").add(
  HttpApiEndpoint.get("bootstrap", "/system/bootstrap/:surface", {
    params: { surface: Schema.Literals(["home", "console"]) },
    success: SystemBootstrap,
    error: operationErrors
  }).annotate(OpenApi.Summary, "Read startup state for Home or Console")
).middleware(MemberSession)

/**
 * Fixed projections only. Each inventory field is selected explicitly by the server.
 * @stability unstable
 * @category contracts
 * @since 0.0.1
 */
export const dashboard = HttpApiGroup.make("dashboard").add(
  HttpApiEndpoint.post("widget", "/system/home/widget", {
    payload: Schema.Struct({ installation: InstallationId, revision: Schema.Int, key: uuid, input: WidgetInput }),
    success: Schema.NullOr(Snapshot),
    error: operationErrors
  }).annotate(OpenApi.Summary, "Render a Home widget snapshot"),
  HttpApiEndpoint.get("home", "/system/home", {
    error: operationErrors,
    success: Schema.Struct({
      apps: Schema.Array(link),
      inbox: Schema.Array(item),
      runs: Schema.Array(item),
      approvals: Schema.Array(item),
      machines: Schema.Array(
        Schema.Struct({ id: text, name: text, heartbeat: Schema.NullOr(Schema.Int), draining: Schema.Boolean })
      )
    })
  }).annotate(OpenApi.Summary, "Read the owner's Home summary"),
  HttpApiEndpoint.get("runOrigin", "/system/runs/:id/origin", {
    params: { id: RunId },
    success: Schema.Array(Schema.Struct({ id: RunId, trace: Schema.NullOr(text) })),
    error: operationErrors
  }).annotate(OpenApi.Summary, "Read the trace that started a run"),
  HttpApiEndpoint.get("inventory", "/system/inventory/:section", {
    params: { section: inventory },
    query: { before: Schema.optionalKey(uuid) },
    error: operationErrors,
    success: Schema.Array(
      Schema.Record(
        text,
        Schema.Union([
          text,
          Schema.Number,
          Schema.Boolean,
          Schema.Null,
          Schema.Array(text),
          Schema.Array(Schema.Struct({ principal: text, used: Schema.Int, reserved: Schema.Int }))
        ])
      )
    )
  }).annotate(OpenApi.Summary, "List one inventory section"),
  HttpApiEndpoint.get("storagePlacement", "/system/storage/placement", {
    error: operationErrors,
    success: Schema.Struct({
      enabled: Schema.Boolean,
      attached: Schema.Boolean,
      destination: text,
      state: Schema.Literals(["ready", "moving", "failed"]),
      revision: uuid,
      reason: Schema.NullOr(text),
      pending: Schema.Int,
      retained: Schema.Int,
      until: Schema.NullOr(Schema.Int),
      files: Schema.Array(Schema.Struct({ location: text, files: Schema.Int, bytes: Schema.Int }))
    })
  }).annotate(OpenApi.Summary, "Read where files are stored"),
  HttpApiEndpoint.post("moveStorage", "/system/storage/placement", {
    error: operationErrors,
    payload: Schema.Struct({
      destination: Schema.Literals(["local", "primary", "release"]),
      revision: uuid
    }),
    success: Schema.Struct({ ok: Schema.Boolean })
  }).middleware(FreshSignIn).annotate(OpenApi.Summary, "Move file storage to another destination"),
  HttpApiEndpoint.post("changeAccess", "/system/access/:id", {
    params: { id: uuid },
    error: operationErrors,
    payload: AccessChange,
    success: Schema.Struct({ id: uuid })
  }).middleware(FreshSignIn).annotate(OpenApi.Summary, "Change a share or guest access")
).middleware(OwnerSession)
