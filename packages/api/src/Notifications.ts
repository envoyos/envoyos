/**
 * System inbox and per-origin notification registration contracts.
 *
 * @stability unstable
 * @since 0.0.1
 */
import {
  channelKind,
  destinationRegistration,
  notification,
  preference,
  pushDestination,
  verificationCode
} from "@envoyos/protocol/Notifications"
import { FreshSignInRequired } from "@envoyos/sdk/Errors"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { operationErrors as error, uuid } from "./Contract.ts"
import { FreshSignIn, OwnerSession, Surface } from "./Security.ts"

const params = { id: uuid }

// Changing a delivery target requires a recent sign-in, which the channel registry checks.
const destinationErrors = [...error, FreshSignInRequired]

const id = Schema.Struct(params)

const total = Schema.Struct({ count: Schema.Int })

const optional = Schema.optionalKey(Schema.NonEmptyString)

const time = Schema.NullOr(Schema.Int)

const registered = Schema.Struct({ id: uuid, verification: Schema.String })

const item = Schema.Struct({
  id: uuid,
  content: notification,
  updated: Schema.Int,
  count: Schema.Int,
  read: time
})

const detail = Schema.Struct({
  id: uuid,
  action: Schema.NullOr(Schema.Struct({ label: Schema.String, path: Schema.String })),
  history: Schema.Array(Schema.Struct({
    id: uuid,
    at: Schema.Int,
    content: notification,
    channel: Schema.NullOr(uuid),
    label: Schema.NullOr(Schema.String),
    reason: Schema.NullOr(Schema.String),
    state: Schema.NullOr(Schema.String),
    due: time,
    attempts: time,
    status: time,
    batch: Schema.NullOr(uuid),
    started: time,
    finished: time
  }))
})

const channel = Schema.Struct({
  id: uuid,
  label: Schema.String,
  kind: channelKind,
  origin: Schema.NullOr(Schema.String),
  device: Schema.NullOr(Schema.String),
  created: Schema.Int,
  verified: time,
  disabled: time
})

/**
 * Inbox and verified delivery controls for the owner session.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const notifications = HttpApiGroup.make("notifications").add(
  HttpApiEndpoint.get("list", "/system/notifications", {
    query: {
      app: optional,
      category: optional,
      before: Schema.optionalKey(uuid),
      unread: Schema.optionalKey(Schema.Literals(["true", "false"]))
    },
    error,
    success: Schema.Array(item)
  }),
  HttpApiEndpoint.get("unread", "/system/notifications/unread", { error, success: total }),
  HttpApiEndpoint.post("readAll", "/system/notifications/read-all", { error, success: total }),
  HttpApiEndpoint.post("test", "/system/notifications/test", { error, success: id }),
  HttpApiEndpoint.get("preferences", "/system/notifications/preferences", { error, success: Schema.Array(preference) }),
  HttpApiEndpoint.post("save", "/system/notifications/preferences", {
    payload: preference,
    error,
    success: preference
  }),
  HttpApiEndpoint.get("channels", "/system/notifications/channels", { error, success: Schema.Array(channel) }),
  HttpApiEndpoint.post("telegramCheck", "/system/notifications/telegram/check", {
    error,
    success: Schema.Struct({
      state: Schema.Literals(["unconfigured", "identity", "callback", "unlinked", "chat", "ready", "unavailable"]),
      checkedAt: Schema.Int
    })
  }),
  HttpApiEndpoint.post("telegramInvite", "/system/notifications/telegram", {
    error,
    success: Schema.Struct({ url: Schema.String, expires: Schema.Int })
  }).middleware(FreshSignIn),
  HttpApiEndpoint.post("register", "/system/notifications/channels", {
    payload: destinationRegistration,
    error: destinationErrors,
    success: registered
  }),
  HttpApiEndpoint.post("verify", "/system/notifications/channels/:id/verify", {
    params,
    payload: Schema.Struct({ code: verificationCode }),
    error: destinationErrors,
    success: Schema.Struct({ verified: Schema.Boolean })
  }),
  HttpApiEndpoint.post("disable", "/system/notifications/channels/:id/disable", {
    params,
    error: destinationErrors,
    success: id
  }),
  HttpApiEndpoint.get("inspect", "/system/notifications/:id", { params, error, success: detail }),
  HttpApiEndpoint.post("read", "/system/notifications/:id/read", { params, error, success: total })
).middleware(OwnerSession)

/**
 * Push registrations belong to one trusted application origin and device. Only the owner registers a device. The
 * group is named `push:<app>`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const pushGroup = <const App extends string>(app: App) =>
  HttpApiGroup.make(`push:${app}`).add(
    HttpApiEndpoint.get("key", "/notifications/push-key", {
      error,
      success: Schema.Struct({ publicKey: Schema.NonEmptyString })
    }),
    HttpApiEndpoint.post("subscribe", "/notifications/push", {
      payload: Schema.Struct({ label: destinationRegistration.fields.label, destination: pushDestination }),
      error: destinationErrors,
      success: registered
    })
  ).middleware(OwnerSession).annotate(Surface, app).annotate(
    OpenApi.Description,
    "Send the __Host-" + app + " session cookie, and x-csrf on POST."
  )
