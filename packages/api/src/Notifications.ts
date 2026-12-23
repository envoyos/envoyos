/**
 * System inbox and per-origin notification registration contracts.
 *
 * @stability unstable
 * @since 0.0.1
 */
import {
  ChannelKind,
  DestinationRegistration,
  Notification,
  Preference,
  PushDestination,
  PushRenewal,
  VerificationCode
} from "@envoyos/protocol/Notifications"
import { Forbidden, FreshSignInRequired } from "@envoyos/sdk/Errors"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { cursorPage, operationErrors as error, Uuid } from "./Contract.ts"
import { FreshSignIn, HomeOrigin, OwnerSession, Public, Surface } from "./Security.ts"

const params = { id: Uuid }

// Changing a delivery target requires a recent sign-in, which the channel registry checks.
const destinationErrors = [...error, FreshSignInRequired]

const id = Schema.Struct(params)

const total = Schema.Struct({ count: Schema.Int })

const optional = Schema.optionalKey(Schema.NonEmptyString)

const time = Schema.NullOr(Schema.Int)

const registered = Schema.Struct({ id: Uuid, verification: Schema.String })

const item = Schema.Struct({
  id: Uuid,
  content: Notification,
  updated: Schema.Int,
  count: Schema.Int,
  read: time
})

const detail = Schema.Struct({
  id: Uuid,
  action: Schema.NullOr(Schema.Struct({ label: Schema.String, path: Schema.String })),
  history: Schema.Array(Schema.Struct({
    id: Uuid,
    at: Schema.Int,
    content: Notification,
    channel: Schema.NullOr(Uuid),
    label: Schema.NullOr(Schema.String),
    reason: Schema.NullOr(Schema.String),
    state: Schema.NullOr(Schema.String),
    due: time,
    attempts: time,
    status: time,
    batch: Schema.NullOr(Uuid),
    started: time,
    finished: time
  }))
})

const channel = Schema.Struct({
  id: Uuid,
  label: Schema.String,
  kind: ChannelKind,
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
 * @category groups
 * @since 0.0.1
 */
export const notifications = HttpApiGroup.make("notifications").add(
  HttpApiEndpoint.get("list", "/system/notifications", {
    query: {
      app: optional,
      category: optional,
      before: Schema.optionalKey(Uuid),
      unread: Schema.optionalKey(Schema.Literals(["true", "false"]))
    },
    error,
    success: cursorPage(item)
  }).annotate(OpenApi.Summary, "List the owner's notifications, 50 per page, newest first"),
  HttpApiEndpoint.get("unread", "/system/notifications/unread", { error, success: total }).annotate(
    OpenApi.Summary,
    "Count unread notifications"
  ),
  HttpApiEndpoint.post("readAll", "/system/notifications/read-all", { error, success: total }).annotate(
    OpenApi.Summary,
    "Mark all notifications read"
  ),
  HttpApiEndpoint.post("test", "/system/notifications/test", { error, success: id }).annotate(HomeOrigin, true)
    .annotate(
      OpenApi.Summary,
      "Send a test notification"
    ),
  HttpApiEndpoint.get("preferences", "/system/notifications/preferences", { error, success: Schema.Array(Preference) })
    .annotate(OpenApi.Summary, "List notification preferences"),
  HttpApiEndpoint.post("save", "/system/notifications/preferences", {
    payload: Preference,
    error,
    success: Preference
  }).annotate(OpenApi.Summary, "Save a notification preference"),
  HttpApiEndpoint.get("channels", "/system/notifications/channels", { error, success: Schema.Array(channel) }).annotate(
    HomeOrigin,
    true
  ).annotate(
    OpenApi.Summary,
    "List delivery channels"
  ),
  HttpApiEndpoint.get("configured", "/system/notifications/configured", {
    error,
    success: Schema.Struct({
      email: Schema.Boolean,
      sms: Schema.Boolean,
      push: Schema.Boolean,
      telegram: Schema.Boolean
    })
  }).annotate(OpenApi.Summary, "List the channel kinds this server can send"),
  HttpApiEndpoint.post("telegramCheck", "/system/notifications/telegram/check", {
    error,
    success: Schema.Struct({
      state: Schema.Literals(["unconfigured", "identity", "callback", "unlinked", "chat", "ready", "unavailable"]),
      checkedAt: Schema.Int
    })
  }).annotate(OpenApi.Summary, "Check the Telegram link status"),
  HttpApiEndpoint.post("telegramInvite", "/system/notifications/telegram", {
    error,
    success: Schema.Struct({ url: Schema.String, expires: Schema.Int })
  }).middleware(FreshSignIn).annotate(OpenApi.Summary, "Create a Telegram link invite"),
  HttpApiEndpoint.post("register", "/system/notifications/channels", {
    payload: DestinationRegistration,
    error: destinationErrors,
    success: registered
  }).annotate(OpenApi.Summary, "Register a delivery channel"),
  HttpApiEndpoint.post("verify", "/system/notifications/channels/:id/verify", {
    params,
    payload: Schema.Struct({ code: VerificationCode }),
    error: destinationErrors,
    success: Schema.Struct({ verified: Schema.Boolean })
  }).annotate(OpenApi.Summary, "Verify a delivery channel with its code"),
  HttpApiEndpoint.post("disable", "/system/notifications/channels/:id/disable", {
    params,
    error: destinationErrors,
    success: id
  }).annotate(HomeOrigin, true).annotate(OpenApi.Summary, "Disable a delivery channel"),
  HttpApiEndpoint.get("inspect", "/system/notifications/:id", { params, error, success: detail }).annotate(
    OpenApi.Summary,
    "Read one notification"
  ),
  HttpApiEndpoint.post("read", "/system/notifications/:id/read", { params, error, success: total }).annotate(
    OpenApi.Summary,
    "Mark one notification read"
  )
).middleware(OwnerSession)

/**
 * Push registrations belong to one trusted application origin and device. Only the owner registers a device. A
 * device's service worker renews its channel without a session when the browser replaces the subscription: the old
 * subscription's secret is the proof. The group is named `push:<app>`.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const pushGroup = <const App extends string>(app: App) =>
  HttpApiGroup.make(`push:${app}`).add(
    HttpApiEndpoint.get("key", "/notifications/push-key", {
      error,
      success: Schema.Struct({ publicKey: Schema.NonEmptyString })
    }).annotate(OpenApi.Summary, "Read the web push public key"),
    HttpApiEndpoint.post("subscribe", "/notifications/push", {
      payload: Schema.Struct({ label: DestinationRegistration.fields.label, destination: PushDestination }),
      error: destinationErrors,
      success: registered
    }).annotate(OpenApi.Summary, "Register this device for push notifications")
  ).middleware(OwnerSession).add(
    HttpApiEndpoint.post("renew", "/notifications/push/renew", {
      payload: PushRenewal,
      error: [...error, Forbidden],
      success: id
    })
      .middleware(Public)
      .annotate(OpenApi.Summary, "Move this device's push channel to its new subscription")
  ).annotate(Surface, app).annotate(HomeOrigin, app === "system").annotate(
    OpenApi.Description,
    "Send the __Host-" + app + " session cookie, and x-csrf on POST. Renewal needs neither."
  )

/**
 * Home's push registration under the system session, at `/system/notifications/push-key` and
 * `/system/notifications/push`. Core records the request's `Origin` as the channel origin.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const systemPush = pushGroup("system").prefix("/system")
