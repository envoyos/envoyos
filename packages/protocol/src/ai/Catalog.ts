/**
 * The model price catalog and lookup of a profile's catalog entry.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { Positive, Profile, Provider, rates } from "./Profiles.ts"

/**
 * Base prices per million tokens in USD microdollars.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const CatalogEntry = Schema.Struct({
  provider: Provider,
  model: Profile.fields.model,
  ...rates,
  context: Schema.optionalKey(Positive),
  maxTokens: Schema.optionalKey(Positive),
  tools: Schema.optionalKey(Schema.Boolean),
  vision: Schema.optionalKey(Schema.Boolean),
  structured: Schema.optionalKey(Schema.Boolean)
})

/**
 * Custom endpoints may reuse an unambiguous catalog ID. Never guess from partial names.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export function catalogModel(
  entries: ReadonlyArray<typeof CatalogEntry.Type>,
  provider: typeof Provider.Type,
  model: string
) {
  const matches = entries.filter((item) =>
    item.model === model && (item.provider === provider || provider === "compatible")
  )
  return matches.length === 1 ? matches[0] : undefined
}
