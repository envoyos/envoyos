/**
 * The owner's timeline of what installed apps published, for Home. It stays apart from the dashboard group, so the
 * desktop's landing never loads these schemas.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { applicationId, Uuid } from "@envoyos/sdk/Identifiers"
import { Reference } from "@envoyos/sdk/Resource"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { cursorPage, operationErrors, pageCursor } from "./Contract.ts"
import { HomeOrigin, OwnerSession } from "./Security.ts"

/**
 * One event an app published. `name` is the raw event name, as `<app>.<topic>`, and `topic` is the app's own part of
 * it. `reference` is the record the event is about. `occurred` is Unix milliseconds.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ActivityEvent = Schema.Struct({
  id: Uuid,
  app: applicationId,
  appName: Schema.String,
  name: Schema.String,
  topic: Schema.String,
  version: Schema.Int,
  reference: Reference,
  occurred: Schema.Int
})

/**
 * A decoded `ActivityEvent`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ActivityEvent = typeof ActivityEvent.Type

/**
 * Home's activity timeline.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const activity = HttpApiGroup.make("activity").add(
  HttpApiEndpoint.get("list", "/system/activity", {
    query: { cursor: Schema.optionalKey(pageCursor) },
    error: operationErrors,
    success: cursorPage(ActivityEvent)
  }).annotate(HomeOrigin, true).annotate(
    OpenApi.Summary,
    "List what installed apps published, newest first, up to 100 per page. Pass `next` as `cursor` for the following page"
  )
).middleware(OwnerSession)
