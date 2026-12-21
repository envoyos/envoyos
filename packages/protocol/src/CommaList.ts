/**
 * Comma-separated text inputs.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema, SchemaGetter } from "effect"

/**
 * Text typed as a comma-separated list. Decoding trims each item and drops empty ones, so a trailing comma adds
 * nothing, and keeps every other character, dashes included. Encoding joins with `", "`. Add
 * `.check(Schema.isMinLength(1))` where the list is required.
 *
 * ```ts
 * import { CommaList } from "@envoyos/protocol/CommaList"
 * import { Schema } from "effect"
 *
 * Schema.decodeSync(CommaList)("a, b,") // ["a", "b"]
 * ```
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const CommaList = Schema.String.pipe(
  Schema.decodeTo(Schema.Array(Schema.NonEmptyString), {
    decode: SchemaGetter.transform((text) => text.split(",").map((item) => item.trim()).filter((item) => item !== "")),
    encode: SchemaGetter.transform((items) => items.join(", "))
  })
)
