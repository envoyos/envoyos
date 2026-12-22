/**
 * Publisher-declared settings of a managed app. Stored values never return to the browser, so the form starts
 * empty and a blank field keeps the saved value.
 * @stability unstable
 * @since 0.0.1
 */
import type { Setting } from "@envoyos/sdk/Manifest"
import { Schema, SchemaGetter } from "effect"

type Field = typeof Setting.Type

/**
 * Whether the owner types this setting. Generated secrets and extension origins come from the release.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const editable = (field: Field) => !field.generated && field.kind !== "extension-origin"

/**
 * What the settings inputs hold: a text value and a clear switch per setting key. `publisher` is the fingerprint the
 * owner types to approve a private publisher, and is empty otherwise.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ApplicationSettingsValues = Schema.Struct({
  publisher: Schema.String,
  values: Schema.Record(Schema.String, Schema.String),
  clear: Schema.Record(Schema.String, Schema.Boolean)
})

/**
 * Empty inputs for these settings.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function applicationSettingsValues(fields: ReadonlyArray<Field>): typeof ApplicationSettingsValues.Type {
  return {
    publisher: "",
    values: Object.fromEntries(fields.map(({ key }) => [key, ""])),
    clear: Object.fromEntries(fields.map(({ key }) => [key, false]))
  }
}

/**
 * Decode the inputs to the settings the host saves: a cleared key maps to `""`, a typed value to itself, and a blank
 * key is left out so the host keeps it. A required setting with no saved value fails on its own field. When
 * `publisher` is given, the typed fingerprint must match it.
 *
 * ```ts
 * import { Schema } from "effect"
 * import { applicationSettingsForm } from "./features/platform/model/applicationSettings.ts"
 *
 * const fields = [{ key: "API_URL", label: "API address", kind: "url", required: true }] as const
 * Schema.decodeSync(applicationSettingsForm({ fields, configured: ["API_URL"] }))({
 *   publisher: "",
 *   values: { API_URL: "" },
 *   clear: { API_URL: false }
 * }) // {}
 * ```
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const applicationSettingsForm = ({ fields, configured, publisher }: {
  readonly fields: ReadonlyArray<Field>
  readonly configured: ReadonlyArray<string>
  readonly publisher?: string | undefined
}) =>
  ApplicationSettingsValues.check(
    Schema.makeFilter(({ values }) => {
      const missing = fields.find((field) =>
        editable(field) && field.required && !configured.includes(field.key) && !values[field.key]?.trim()
      )

      return !missing || { path: ["values", missing.key], issue: "Enter " + missing.label + "." }
    }),
    Schema.makeFilter((values) =>
      publisher === undefined || values.publisher === publisher ||
      { path: ["publisher"], issue: "Enter the fingerprint exactly as the publisher shows it." }
    )
  ).pipe(
    Schema.decodeTo(Schema.Record(Schema.String, Schema.String), {
      decode: SchemaGetter.transform(({ values, clear }) =>
        Object.fromEntries(fields.flatMap(({ key }): ReadonlyArray<readonly [string, string]> => {
          if (clear[key]) return [[key, ""]]

          const value = values[key] ?? ""

          return value ? [[key, value]] : []
        }))
      ),
      encode: SchemaGetter.transform((settings) => ({
        ...applicationSettingsValues(fields),
        values: { ...applicationSettingsValues(fields).values, ...settings }
      }))
    })
  )
