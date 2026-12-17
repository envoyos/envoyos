/**
 * The personal summary excludes operator records and session proofs.
 * @stability unstable
 * @since 0.0.1
 */
import { Desktop } from "@envoyos/sdk/Application"
import { bootstrapSchema } from "@envoyos/sdk/Session"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup } from "effect/http-api"

import { uuid, workflowErrors } from "./Contract.ts"

/**
 * A snapshot of recent activity for the owner. Counts stop at the most recent 12 inbox items.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SystemBootstrap = bootstrapSchema(Schema.Struct({
  sampledAt: Schema.Int,
  latestAt: Schema.NullOr(Schema.Int),
  recent: Schema.Int,
  unread: Schema.Int
}))

/**
 * Verified startup state for Home and Console.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SystemBootstrap = typeof SystemBootstrap.Type

const text = Schema.String
const link = Schema.Struct({
  id: text,
  name: text,
  host: text,
  icon: Schema.optionalKey(text),
  desktop: Schema.optionalKey(Desktop),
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
 * Fixed projections only. Each inventory field is selected explicitly by the server.
 * @stability unstable
 * @category contracts
 * @since 0.0.1
 */
export const dashboard = HttpApiGroup.make("dashboard").add(
  HttpApiEndpoint.get("bootstrap", "/system/bootstrap/:surface", {
    params: { surface: Schema.Literals(["home", "console"]) },
    success: SystemBootstrap,
    error: workflowErrors
  }),
  HttpApiEndpoint.get("home", "/system/home", {
    error: workflowErrors,
    success: Schema.Struct({
      apps: Schema.Array(link),
      inbox: Schema.Array(item),
      runs: Schema.Array(item),
      approvals: Schema.Array(item),
      machines: Schema.Array(
        Schema.Struct({ id: text, name: text, heartbeat: Schema.NullOr(Schema.Int), draining: Schema.Boolean })
      )
    })
  }),
  HttpApiEndpoint.get("runOrigin", "/system/runs/:id/origin", {
    params: { id: uuid },
    success: Schema.Array(Schema.Struct({ id: uuid, trace: Schema.NullOr(text) })),
    error: workflowErrors
  }),
  HttpApiEndpoint.get("inventory", "/system/inventory/:section", {
    params: { section: inventory },
    query: { before: Schema.optionalKey(uuid) },
    error: workflowErrors,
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
  }),
  HttpApiEndpoint.post("changeAccess", "/system/access/:id", {
    params: { id: uuid },
    error: workflowErrors,
    payload: Schema.Struct({ action: Schema.Literals(["confirm", "reset", "cancel", "revoke", "unpublish"]) }),
    success: Schema.Struct({ id: uuid })
  })
)
