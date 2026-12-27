/**
 * The storage limit dialog of one app.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

// The page shows sizes in multiples of 1024, so a gigabyte here is 1024³ bytes.
const gigabyte = 1024 ** 3

/**
 * Bytes as gigabytes of 1024³ bytes, the unit the page shows sizes in. The division is by a power of two, so
 * `limitBytes` gives back the same bytes.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export const limitGigabytes = (bytes: number) => bytes / gigabyte

/**
 * A limit in gigabytes as whole bytes.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export const limitBytes = (gigabytes: number) => Math.round(gigabytes * gigabyte)

/**
 * The dialog's limit in gigabytes. `minimum` is the stored plus reserved bytes, which a limit may not undercut, and
 * `minimumLabel` is that size as the page shows it.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export function storageLimitForm(minimum: number, minimumLabel: string) {
  return Schema.Struct({
    limit: Schema.NullOr(Schema.Number).check(
      Schema.makeFilter((limit) => {
        if (limit === null || !Number.isSafeInteger(limitBytes(limit))) return "Enter a limit in GB."

        return limitBytes(limit) >= minimum || "The minimum is " + minimumLabel + ", which is already in use."
      })
    )
  })
}
