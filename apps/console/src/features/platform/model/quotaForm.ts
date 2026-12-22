/**
 * The storage limit dialog of one app.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema, SchemaGetter } from "effect"

const decimal = /^\d+(?:\.\d{1,9})?$/

/**
 * Bytes as gigabytes with up to nine decimal places and no trailing zeros, so the value round-trips exactly.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function gigabytes(value: number) {
  return Math.floor(value / 1e9) + ("." + String(value % 1e9).padStart(9, "0")).replace(/\.?0+$/, "")
}

function toBytes(text: string) {
  const [whole, fraction = ""] = text.trim().split(".")
  return Number(whole + fraction.padEnd(9, "0"))
}

/**
 * Decode the dialog to a limit in bytes. `minimum` is the stored plus reserved bytes, which a limit may not undercut,
 * and `minimumLabel` is that size as the page shows it.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export function quotaForm(minimum: number, minimumLabel: string) {
  return Schema.Struct({
    limit: Schema.String.check(
      Schema.makeFilter((text) =>
        (decimal.test(text.trim()) && Number.isSafeInteger(toBytes(text))) ||
        "Enter a valid limit in GB with up to nine decimal places."
      ),
      Schema.makeFilter((text) =>
        !decimal.test(text.trim()) || toBytes(text) >= minimum ||
        "The minimum is " + minimumLabel + ", including reservations."
      )
    )
  }).pipe(
    Schema.decodeTo(Schema.Struct({ limit: Schema.Int }), {
      decode: SchemaGetter.transform((values) => ({ limit: toBytes(values.limit) })),
      encode: SchemaGetter.transform((quota) => ({ limit: gigabytes(quota.limit) }))
    })
  )
}
