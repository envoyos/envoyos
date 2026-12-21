/**
 * Home desktop declarations: shortcuts, commands and publisher widgets that open at the installation origin.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { displayName } from "./Identifiers.ts"
import { Definition, destination } from "./Widgets.ts"

const desktopLink = Schema.Struct({
  id: Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_-]{0,63}$/)),
  name: displayName,
  path: destination
})

const uniqueDesktopIds = Schema.makeFilter((items: ReadonlyArray<{ readonly id: string }>) =>
  new Set(items.map((item) => item.id)).size === items.length || "Duplicate desktop ID"
)

const desktopLinks = Schema.Array(desktopLink).check(Schema.isMaxLength(16), uniqueDesktopIds)

const widgetValue = Schema.NonEmptyString.check(Schema.isTrimmed(), Schema.isMaxLength(64))

const metric = {
  value: widgetValue,
  caption: Schema.optionalKey(displayName)
}

/**
 * Public release metadata rendered by Home. Values are plain text. Trend samples
 * run oldest to newest. Each link resolves at the installation origin.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DesktopWidget = Schema.Union([
  Definition,
  Schema.Struct({
    ...desktopLink.fields,
    kind: Schema.optionalKey(Schema.Literal("text")),
    text: Schema.NonEmptyString.check(Schema.isTrimmed(), Schema.isMaxLength(256))
  }),
  Schema.Struct({ ...desktopLink.fields, kind: Schema.Literal("metric"), ...metric }),
  Schema.Struct({
    ...desktopLink.fields,
    kind: Schema.Literal("trend"),
    ...metric,
    points: Schema.Array(Schema.Finite).check(Schema.isMinLength(2), Schema.isMaxLength(64))
  }),
  Schema.Struct({
    ...desktopLink.fields,
    kind: Schema.Literal("list"),
    rows: Schema.Array(Schema.Struct({ label: displayName, value: widgetValue })).check(
      Schema.isMinLength(1),
      Schema.isMaxLength(6)
    )
  }),
  Schema.Struct({
    ...desktopLink.fields,
    kind: Schema.Literal("shortcuts"),
    links: Schema.Array(desktopLink).check(Schema.isMinLength(1), Schema.isMaxLength(6), uniqueDesktopIds)
  })
])

/**
 * A single Home widget, namespaced by the installation and its stable widget ID.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type DesktopWidget = typeof DesktopWidget.Type

/**
 * Home displays publisher widgets and opens links at the installation origin.
 * Commands open routes. Each route must enforce its own permissions.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Desktop = Schema.Struct({
  shortcuts: Schema.optionalKey(desktopLinks),
  commands: Schema.optionalKey(desktopLinks),
  widgets: Schema.optionalKey(Schema.Array(DesktopWidget).check(Schema.isMaxLength(8), uniqueDesktopIds))
})
