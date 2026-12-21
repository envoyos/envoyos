/**
 * The charge review's value and the rule that turns it into a verified cost.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema, SchemaGetter } from "effect"

import { isMoney, microdollars } from "./spend.ts"

/**
 * What the dialog's input holds: the verified cost in decimal dollars.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ChargeReviewValues = Schema.Struct({
  cost: Schema.String.check(
    Schema.makeFilter((text) => isMoney(text) || "Enter $0 to $1,000,000 with up to 6 decimal places.")
  )
})

/**
 * Decode the verified cost to microdollars, the unit `settle` takes.
 *
 * ```ts
 * import { Schema } from "effect"
 * import { chargeReviewForm } from "./features/intelligence/model/chargeReviewForm.ts"
 *
 * Schema.decodeSync(chargeReviewForm)({ cost: "0.25" }) // { cost: 250000 }
 * ```
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const chargeReviewForm = ChargeReviewValues.pipe(
  Schema.decodeTo(Schema.Struct({ cost: Schema.Int }), {
    decode: SchemaGetter.transform((values) => ({ cost: microdollars(values.cost) })),
    encode: SchemaGetter.transform((charge) => ({ cost: String(charge.cost / 1_000_000) }))
  })
)
