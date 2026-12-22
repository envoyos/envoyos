/**
 * The storage limit dialog of one app.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema, SchemaGetter } from "effect"

const decimal = /^\d+(?:\.\d+)?$/
// The page shows sizes in multiples of 1024, so a gigabyte here is 1024³ bytes.
const gigabyte = 1024 ** 3
// Ten decimal places resolve a twentieth of a byte, so a limit shown this way decodes back to the same bytes.
const places = 1e10

/**
 * Bytes as gigabytes of 1024³ bytes, the unit the page shows sizes in, with no trailing zeros. The value decodes back
 * to the same bytes.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function gigabytes(value: number) {
  const fraction = Math.round((value % gigabyte) / gigabyte * places)
  const whole = Math.floor(value / gigabyte) + (fraction === places ? 1 : 0)

  return (whole + "." + String(fraction % places).padStart(10, "0")).replace(/\.?0+$/, "")
}

function toBytes(text: string) {
  const [whole, fraction = ""] = text.trim().split(".")

  return Number(whole) * gigabyte + Math.round(Number("0." + fraction) * gigabyte)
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
        "Enter a limit in GB, such as 5.25."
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
