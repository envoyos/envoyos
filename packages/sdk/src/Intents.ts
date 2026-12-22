/**
 * Intent handlers: how an application offers to open, edit, receive or capture another app's item through Home. The
 * owner picks the handler, so a handler needs no standing link to the source app.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { applicationId, displayName } from "./Identifiers.ts"
import { OperationVersion } from "./Operations.ts"
import { resourceName } from "./Resource.ts"
import { destination } from "./Widgets.ts"

const mediaType = Schema.String.check(
  Schema.isMaxLength(128),
  Schema.isPattern(/^[a-z0-9][a-z0-9!#$&^_.+-]*\/(?:\*|[a-z0-9][a-z0-9!#$&^_.+-]*)$/)
)

const kind = Schema.TemplateLiteral([applicationId, "/", resourceName])

/**
 * What an intent asks for. `open` and `edit` navigate to the handler's `path`. `share` and `capture` run the handler's
 * `operation`, which must be provided to the `home` audience.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Action = Schema.Literals(["open", "edit", "share", "capture"])

/**
 * One handler. `accepts` lists reference kinds as `app/kind`, media types such as `image/*`, and whether plain text is
 * accepted. Declare at least one of them.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Handler = Schema.Struct({
  id: Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_-]{0,63}$/)),
  action: Action,
  title: displayName,
  accepts: Schema.Struct({
    kinds: Schema.optionalKey(
      Schema.Array(kind).check(Schema.isMinLength(1), Schema.isMaxLength(16), Schema.isUnique())
    ),
    mediaTypes: Schema.optionalKey(
      Schema.Array(mediaType).check(Schema.isMinLength(1), Schema.isMaxLength(16), Schema.isUnique())
    ),
    text: Schema.optionalKey(Schema.Literal(true))
  }).check(
    Schema.makeFilter((accepts) => !!(accepts.kinds || accepts.mediaTypes || accepts.text) || "Declare what it accepts")
  ),
  path: Schema.optionalKey(destination),
  operation: Schema.optionalKey(OperationVersion)
}).check(
  Schema.makeFilter((handler) =>
    (handler.action === "open" || handler.action === "edit"
      ? !!handler.path && !handler.operation
      : !!handler.operation && !handler.path) ||
    "Open and edit handlers need a path. Share and capture handlers need an operation."
  )
)

/**
 * A decoded intent handler.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Handler = typeof Handler.Type

/**
 * Every handler an application declares.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Handlers = Schema.Array(Handler).check(
  Schema.isMaxLength(16),
  Schema.makeFilter((items) => new Set(items.map((item) => item.id)).size === items.length || "Duplicate handler")
)
