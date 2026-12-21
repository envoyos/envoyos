/**
 * The host and service settings forms. Bounds come from the host's own schemas, so the form and the host agree.
 * @stability unstable
 * @since 0.0.1
 */
import { RuntimeSettings, ServiceSettings } from "@envoyos/protocol/HostProviders"
import { Schema, SchemaGetter } from "effect"

// A number input holds text. Decoding parses it and then applies the field's own bounds.
const number = <S extends Schema.Codec<number>>(field: S) =>
  Schema.String.pipe(
    Schema.decodeTo(Schema.Number, {
      decode: SchemaGetter.transform((text) => text.trim() === "" ? Number.NaN : Number(text)),
      encode: SchemaGetter.transform(String)
    }),
    Schema.decodeTo(field)
  )

/**
 * The host settings form: each runtime limit as text, decoded to `RuntimeSettings`.
 *
 * ```ts
 * import { Schema } from "effect"
 * import { RuntimeSettingsForm } from "./features/settings/model/hostSettingsForm.ts"
 *
 * Schema.decodeSync(RuntimeSettingsForm)({ refreshSeconds: "60", webhooks: "120", mcp: "120", installed: "1200" })
 * // { refreshSeconds: 60, webhooks: 120, mcp: 120, installed: 1200 }
 * ```
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RuntimeSettingsForm = Schema.Struct({
  refreshSeconds: number(RuntimeSettings.fields.refreshSeconds),
  webhooks: number(RuntimeSettings.fields.webhooks),
  mcp: number(RuntimeSettings.fields.mcp),
  installed: number(RuntimeSettings.fields.installed)
})

/**
 * The cache and telemetry form: the cache mode, and the two limits as text, decoded to `ServiceSettings`.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ServiceLimitsForm = Schema.Struct({
  cache: ServiceSettings.fields.cache,
  historySize: number(ServiceSettings.fields.historySize),
  exportPerMinute: number(ServiceSettings.fields.exportPerMinute)
})
