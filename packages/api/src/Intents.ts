/**
 * Owner intents: the Home page where the owner picks which app opens, edits, receives or captures an item another
 * app handed over.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { InstallationId } from "@envoyos/sdk/Identifiers"
import { Action, Described, Dispatched, Handler } from "@envoyos/sdk/Intents"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { operationErrors, Uuid } from "./Contract.ts"
import { HomeOrigin, OwnerSession } from "./Security.ts"

const app = { app: Schema.String, name: Schema.String, icon: Schema.optionalKey(Schema.String) }

/**
 * One app that can take the intent, by installation and handler id.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const IntentHandler = Schema.Struct({
  installation: InstallationId,
  ...app,
  handler: Schema.String,
  title: Schema.String
})

/**
 * An intent as Home shows it. `source` is the installed app that made it, read from Core. `handlers` lists the apps
 * that accept the subject while the intent is `open`, and is empty once it was sent or expired.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const IntentView = Schema.Struct({
  id: Uuid,
  action: Action,
  state: Schema.Literals(["open", "dispatched", "expired"]),
  expiresAt: Schema.Int,
  source: Schema.Struct(app),
  subject: Described,
  handlers: Schema.Array(IntentHandler)
})

/**
 * The owner's pick.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const IntentDispatch = Schema.Struct({ installation: InstallationId, handler: Schema.String })

/**
 * One handler an active web app declares, with the app's origin, so Home can build an open or edit link itself.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const HomeHandler = Schema.Struct({
  installation: InstallationId,
  ...app,
  // The app's manifest id, which Home saves choices under: it survives a reinstall under another slug.
  manifest: Schema.String,
  origin: Schema.String,
  handler: Handler
})

/**
 * Text the owner captures from Home for one capture handler. `key` makes a retry run the handler once.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Capture = Schema.Struct({
  installation: InstallationId,
  handler: Schema.String,
  key: Uuid,
  text: Schema.NonEmptyString.check(Schema.isMaxLength(65536))
})

/**
 * Reads an intent and sends it to the app the owner picks. A pick happens once: a second one, or one after the
 * intent expired, fails `Conflict`. Home also lists every handler, for "Open with", and sends text it captures to a
 * capture handler. Home loads both on demand, so its landing never decodes handlers.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const intents = HttpApiGroup.make("intents").add(
  HttpApiEndpoint.get("read", "/system/intents/:id", {
    params: { id: Uuid },
    error: operationErrors,
    success: IntentView
  }).annotate(HomeOrigin, true).annotate(
    OpenApi.Summary,
    "Show an item another app wants to open or send, and the apps that can take it"
  ),
  HttpApiEndpoint.post("dispatch", "/system/intents/:id/dispatch", {
    params: { id: Uuid },
    payload: IntentDispatch,
    error: operationErrors,
    success: Dispatched
  }).annotate(HomeOrigin, true).annotate(OpenApi.Summary, "Open or send the item with the app the owner picked"),
  HttpApiEndpoint.get("handlers", "/system/home/handlers", {
    error: operationErrors,
    success: Schema.Array(HomeHandler)
  }).annotate(HomeOrigin, true).annotate(OpenApi.Summary, "List the intent handlers of the active web apps"),
  HttpApiEndpoint.post("capture", "/system/intents/capture", {
    payload: Capture,
    error: operationErrors,
    success: Dispatched
  }).annotate(HomeOrigin, true).annotate(
    OpenApi.Summary,
    "Send text the owner captured in Home to an app's capture handler"
  )
).middleware(OwnerSession)
