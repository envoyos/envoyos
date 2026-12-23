/**
 * Intent handlers: how an application offers to open, edit, receive or capture another app's item through Home. The
 * owner picks the handler, so a handler needs no standing link to the source app.
 * @stability unstable
 * @since 0.0.1
 */
import { Option, Schema } from "effect"

import { applicationId, displayName, ObjectId, OperationVersion, RunId, Uuid } from "./Identifiers.ts"
import { parse, resourceName } from "./Resource.ts"
import { StoredFile } from "./Storage.ts"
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

/**
 * A reference in its `envoyos://<app>/<kind>/<id>` text form.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ReferenceUri = Schema.String.check(
  Schema.isMaxLength(1024),
  Schema.makeFilter((uri) => Option.isSome(parse(uri)) || "Expected an envoyos:// reference")
)

const text = Schema.NonEmptyString.check(Schema.isMaxLength(65536))
const facts = { name: StoredFile.fields.name, mediaType: StoredFile.fields.mediaType, bytes: StoredFile.fields.bytes }

/**
 * What the source app hands over: a reference to one of its records, up to 64 Ki characters of text, one of its
 * stored files, or several of them. Core hands the file to the app the owner picks, so the source needs no link to it.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Subject = Schema.Struct({
  reference: Schema.optionalKey(ReferenceUri),
  text: Schema.optionalKey(text),
  file: Schema.optionalKey(ObjectId)
}).check(Schema.makeFilter((subject) => !!(subject.reference || subject.text || subject.file) || "Attach something"))

/**
 * The `intents.create` payload, with the resource `intent`.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const IntentRequest = Schema.Struct({ action: Action, subject: Subject })

/**
 * The `intents.create` reply. Send the owner's browser to `url`, a Home page where the owner picks an app. The intent
 * expires at `expiresAt`, in Unix milliseconds, ten minutes after it was made.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Intent = Schema.Struct({ id: Uuid, url: Schema.String, expiresAt: Schema.Int })

/**
 * The parts of a subject Core shows and matches: the file is described by its name, media type and size.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Described = Schema.Struct({
  reference: Schema.optionalKey(ReferenceUri),
  text: Schema.optionalKey(text),
  file: Schema.optionalKey(Schema.Struct(facts))
})

/**
 * A described subject.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Described = typeof Described.Type

/**
 * The input of a share or capture handler's operation: the intent, the source app's manifest id, or `home` for text
 * the owner captured in Home, and the parts of the subject the handler accepts. `file` describes a file handed to
 * this app alone. Adopt it with `storage.objects.adopt` and `{ intent }` before the run's deadline. The input holds
 * no token, so a run's stored input never carries a credential.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Delivery = Schema.Struct({
  intent: Uuid,
  action: Schema.Literals(["share", "capture"]),
  source: Schema.Union([applicationId, Schema.Literal("home")]),
  reference: Schema.optionalKey(ReferenceUri),
  text: Schema.optionalKey(text),
  file: Schema.optionalKey(Schema.Struct(facts))
})

/**
 * A decoded delivery.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Delivery = typeof Delivery.Type

/**
 * Where an intent went: the handler's page for `open` and `edit`, or the run of its operation for `share` and
 * `capture`, with the handler app's name.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Dispatched = Schema.Union([
  Schema.TaggedStruct("Opened", { url: Schema.String }),
  Schema.TaggedStruct("Sent", { run: RunId, app: Schema.String })
])

const acceptsMediaType = (patterns: ReadonlyArray<string> | undefined, mediaType: string) => {
  const type = mediaType.toLowerCase()

  return patterns?.some((pattern) => pattern.endsWith("/*") ? type.startsWith(pattern.slice(0, -1)) : pattern === type)
}

/**
 * The parts of `subject` that `handler` accepts. Open and edit handlers take only a reference of a kind they list,
 * since they open it by its URI. Share and capture handlers take each part they accept, and receive only those.
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const acceptedParts = (handler: Handler, subject: Described): ReadonlyArray<keyof Described> => {
  const { kinds, mediaTypes, text } = handler.accepts
  const reference = subject.reference === undefined ? undefined : Option.getOrUndefined(parse(subject.reference))
  const parts: Array<keyof Described> = []

  if (reference && kinds?.includes(`${reference.app}/${reference.kind}`)) parts.push("reference")
  if (handler.action === "open" || handler.action === "edit") return parts

  if (subject.text !== undefined && text) parts.push("text")
  if (subject.file && acceptsMediaType(mediaTypes, subject.file.mediaType)) parts.push("file")

  return parts
}

/**
 * The page an open or edit handler shows `reference` on: the handler app's `origin` and `path`, with the reference
 * URI as the `ref` query parameter.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export const openUrl = (origin: string, path: string, reference: string) => {
  const url = new URL(path, origin)
  url.searchParams.set("ref", reference)

  return url.href
}
