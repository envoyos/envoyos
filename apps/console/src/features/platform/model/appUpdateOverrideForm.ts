/**
 * The update schedule and per-app override form.
 * @stability unstable
 * @since 0.0.1
 */
import { UpdatePolicy } from "@envoyos/protocol/Updates"
import { Schema, SchemaGetter } from "effect"

import { isTimeZone } from "../../../lib/timeZones.ts"

type Policy = typeof UpdatePolicy.Type
type Mode = Policy["mode"]

const mode = UpdatePolicy.fields.mode

const frequencies = { 1: "1", 6: "6", 12: "12", 24: "24" } as const
const hours = { "1": 1, "6": 6, "12": 12, "24": 24 } as const

const choice = <S extends Schema.Top>(schema: S) =>
  Schema.String.pipe(Schema.decodeTo(schema, {
    decode: SchemaGetter.passthrough({ strict: false }),
    encode: SchemaGetter.passthrough({ strict: false })
  }))

/**
 * One app's override inputs, by app slug. An empty `mode` means the app follows the default.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AppUpdateOverrideValues = Schema.Struct({
  slug: Schema.String,
  mode: choice(Schema.Union([Schema.Literal(""), mode])),
  repository: Schema.String.check(
    Schema.makeFilter((text) =>
      /^(?:[a-zA-Z0-9_-]{1,80}\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,99})?$/.test(text.trim()) ||
      "Enter a public GitHub repository as owner/repository."
    )
  )
})

/**
 * What the policy inputs hold, with one override row per managed app.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AppUpdatesValues = Schema.Struct({
  mode: choice(mode),
  zone: Schema.String.check(Schema.makeFilter((text) => isTimeZone(text.trim()) || "Choose a time zone, such as UTC.")),
  hour: Schema.String.check(
    Schema.makeFilter((text) => /^(?:[0-9]|1[0-9]|2[0-3])$/.test(text.trim()) || "Enter an hour from 0 to 23.")
  ),
  frequency: choice(Schema.Literals(["1", "6", "12", "24"])),
  overrides: Schema.Array(AppUpdateOverrideValues)
})

/**
 * The form values of a saved policy, with a row for each managed app.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function appUpdatesValues(policy: Policy, slugs: ReadonlyArray<string>): typeof AppUpdatesValues.Type {
  return {
    mode: policy.mode,
    zone: policy.zone,
    hour: String(policy.hour),
    frequency: frequencies[policy.frequency],
    overrides: slugs.map((slug) => {
      const saved = policy.overrides.find((row) => row.slug === slug)

      return { slug, mode: saved?.mode ?? "", repository: saved?.repository ?? "" }
    })
  }
}

/**
 * Decode the form to the policy the host applies. An app row with neither a mode nor a repository adds no override.
 * A row with only a repository keeps `mode` absent, so the app follows the default.
 *
 * ```ts
 * import { Schema } from "effect"
 * import { AppUpdatesForm } from "./features/platform/model/appUpdateOverrideForm.ts"
 *
 * Schema.decodeSync(AppUpdatesForm)({
 *   mode: "stable",
 *   zone: "UTC",
 *   hour: "3",
 *   frequency: "6",
 *   overrides: [{ slug: "tide", mode: "", repository: "envoyos/tide" }]
 * }).overrides // [{ slug: "tide", repository: "envoyos/tide" }]
 * ```
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AppUpdatesForm = AppUpdatesValues.pipe(
  Schema.decodeTo(UpdatePolicy, {
    decode: SchemaGetter.transform((values) => ({
      mode: values.mode,
      zone: values.zone.trim(),
      hour: Number(values.hour),
      frequency: hours[values.frequency],
      overrides: values.overrides.flatMap(({ slug, mode, repository }) => {
        const repo = repository.trim()
        if (!mode && !repo) return []

        return [{ slug, repository: repo, ...mode !== "" && { mode: mode satisfies Mode } }]
      })
    })),
    encode: SchemaGetter.transform((policy) => appUpdatesValues(policy, policy.overrides.map(({ slug }) => slug)))
  })
)
