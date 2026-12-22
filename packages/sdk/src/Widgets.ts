/**
 * Bounded Home layouts and the signed worker contract. Only the manifest supplies actions and paths, and both name
 * operations the app provides to Home.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { operationName } from "./Identifiers.ts"

const id = Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_-]{0,63}$/))
const label = Schema.NonEmptyString.check(Schema.isTrimmed(), Schema.isMaxLength(96))
const size = Schema.Literals(["1x1", "2x1", "2x2", "4x2", "4x4"])
const sizes = Schema.Array(size).check(Schema.isMinLength(1), Schema.isMaxLength(5), Schema.isUnique())
const text = Schema.String.check(Schema.isMaxLength(1024))
const points = Schema.Array(Schema.Finite).check(Schema.isMaxLength(128))
const image = Schema.String.check(
  Schema.isMaxLength(32768),
  Schema.isPattern(/^data:image\/(?:png|jpeg|webp|avif);base64,[A-Za-z0-9+/]+=*$/)
)
const scalar = Schema.Union([text, Schema.Finite, Schema.Boolean])
const setting = Schema.Struct({
  id,
  label,
  options: Schema.Array(label).check(Schema.isMinLength(1), Schema.isMaxLength(32), Schema.isUnique())
})
const action = Schema.Struct({ id, label, operation: operationName })
const unique = Schema.makeFilter((items: ReadonlyArray<{ id: string }>) =>
  new Set(items.map((item) => item.id)).size === items.length || "Duplicate widget field"
)

/**
 * A same-origin path a widget may open. Protocol-relative paths, backslashes, whitespace and control characters are refused.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const destination = Schema.String.check(
  Schema.isMaxLength(512),
  Schema.makeFilter((path) => path.startsWith("/") && !path.startsWith("//") && !/[\\\s\p{Cc}]/u.test(path))
)

/**
 * Stable IDs bind worker values to the signed controls. The first size is the default.
 * @category schemas
 * @stability unstable
 * @since 0.0.1
 */
export const Block = Schema.Struct({
  id,
  kind: Schema.Literals([
    "stack",
    "row",
    "grid",
    "overlay",
    "spacer",
    "text",
    "image",
    "icon",
    "avatar",
    "markdown",
    "chart",
    "gauge",
    "progress",
    "ring",
    "heatmap",
    "button",
    "toggle",
    "slider",
    "input",
    "checkbox",
    "artwork",
    "playback",
    "carousel"
  ]),
  parent: Schema.optionalKey(id),
  text: Schema.optionalKey(text),
  caption: Schema.optionalKey(label),
  value: Schema.optionalKey(Schema.Finite),
  points: Schema.optionalKey(points),
  action: Schema.optionalKey(id),
  path: Schema.optionalKey(destination),
  show: Schema.optionalKey(sizes),
  src: Schema.optionalKey(image),
  images: Schema.optionalKey(Schema.Array(image).check(Schema.isMinLength(1), Schema.isMaxLength(8)))
})

/**
 * List containers before children. Home allows at most four nested levels.
 * @category schemas
 * @stability unstable
 * @since 0.0.1
 */
export const Layout = Schema.Array(Block).check(
  Schema.isMinLength(1),
  Schema.isMaxLength(48),
  unique,
  Schema.makeFilter((blocks) => {
    if (JSON.stringify(blocks).length > 65536) return "Layout exceeds 64 KiB"

    const containers = new Map<string, number>()
    for (const block of blocks) {
      const depth = block.parent ? containers.get(block.parent) : 0
      if (depth === undefined || depth > 4) return "Invalid widget parent"
      if (["stack", "row", "grid", "overlay"].includes(block.kind)) containers.set(block.id, depth + 1)
      if (block.path && block.action) return "Choose an action or a link"
    }

    return true
  })
)

/**
 * Validated sequence of Home blocks.
 * @category models
 * @stability unstable
 * @since 0.0.1
 */
export type Layout = typeof Layout.Type

/**
 * Declare a static composition, or name an operation the app provides to the `home` audience to supply fresh values.
 * `provider` and each `actions[].operation` run the highest version of that operation that is not deprecated.
 * @category schemas
 * @stability unstable
 * @since 0.0.1
 */
export const Definition = Schema.Struct({
  kind: Schema.Literal("live"),
  id,
  name: label,
  path: destination,
  sizes: Schema.optionalKey(sizes),
  settings: Schema.optionalKey(Schema.Array(setting).check(Schema.isMaxLength(8), unique)),
  layout: Layout,
  provider: Schema.optionalKey(operationName),
  actions: Schema.optionalKey(Schema.Array(action).check(Schema.isMaxLength(12), unique)),
  refreshSeconds: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 30, maximum: 86400 })))
}).check(
  Schema.makeFilter((widget) =>
    widget.layout.every((block) => !block.action || widget.actions?.some((a) => a.id === block.action)) ||
    "Missing widget action"
  )
)

/**
 * Public release widget description. Values in this declaration are visible to all release readers.
 * @category models
 * @stability unstable
 * @since 0.0.1
 */
export type Definition = typeof Definition.Type

/**
 * Both the provider operation and each action return replacement display values keyed by block ID.
 * @category schemas
 * @stability unstable
 * @since 0.0.1
 */
export const Snapshot = Schema.Struct({
  values: Schema.Record(id, Schema.Union([scalar, points])).check(
    Schema.makeFilter((values) => Object.keys(values).length <= 48 && JSON.stringify(values).length <= 32768)
  )
})

/**
 * The absence of an action means a read. The operation's job must authorize any requested action.
 * @category schemas
 * @stability unstable
 * @since 0.0.1
 */
export const WidgetInput = Schema.Struct({
  widget: id,
  settings: Schema.Record(id, label).check(Schema.makeFilter((fields) => Object.keys(fields).length <= 8)),
  action: Schema.optionalKey(Schema.Struct({ id, value: scalar }))
})
