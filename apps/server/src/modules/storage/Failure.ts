/**
 * Maps the failures of uploads to the typed HTTP errors in `@envoyos/sdk/Errors`, for use with `declare` from
 * `platform/http/Failure.ts`. A reason that maps to `undefined` dies.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Conflict, Invalid, PayloadTooLarge, QuotaExceeded, UploadRejected } from "@envoyos/sdk/Errors"
import { UploadError } from "@envoyos/storage/Contract"
import { absurd } from "effect"

/**
 * Maps upload failures. A file too large to scan answers like any oversized body.
 *
 * @stability unstable
 * @category mappers
 * @since 0.0.1
 */
export const upload = (error: unknown) => {
  if (!(error instanceof UploadError)) return undefined

  switch (error.reason) {
    case "Invalid":
      return new Invalid()
    case "QuotaExceeded":
      return new QuotaExceeded()
    case "Unscannable":
      return new PayloadTooLarge()
    case "Conflict":
      return new Conflict()
    case "Incomplete":
    case "Integrity":
    case "Rejected":
      return new UploadRejected({ reason: error.reason })
    default:
      return absurd<never>(error.reason)
  }
}
