/**
 * What a model costs, in words the owner can compare.
 * @stability unstable
 * @since 0.0.1
 */
import { type CatalogEntry, catalogModel } from "@envoyos/protocol/ai/Catalog"
import type { Profile } from "@envoyos/protocol/ai/Profiles"
import type { Format } from "@envoyos/ui/format"

/**
 * The catalog's price for a profile's model, or the one saved with the profile.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export function profilePrice(profile: typeof Profile.Type, catalog: ReadonlyArray<typeof CatalogEntry.Type>) {
  return catalogModel(catalog, profile.provider, profile.model) ?? profile.pricing
}

/**
 * A price per million tokens, such as "$2.00 in, $10.00 out". A local model is free.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function priceLabel(
  provider: string | undefined,
  price: { readonly input: number; readonly output: number } | undefined,
  format: Format
) {
  if (provider === "ollama") return "Free"
  if (!price) return "Unknown"

  return format.money(price.input, { exact: true }) + " in, " + format.money(price.output, { exact: true }) + " out"
}
