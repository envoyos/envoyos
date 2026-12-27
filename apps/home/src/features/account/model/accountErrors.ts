/**
 * Failures the browser raises during an account ceremony. The server's refusals arrive as the `@envoyos/sdk/Errors`
 * the identity endpoints declare.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * The emailed invitation code did not match. The server answers `verified: false` instead of failing.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class WrongCode extends Schema.TaggedError<WrongCode>("@envoyos/home/account/WrongCode")("WrongCode", {}) {}

/**
 * The chosen workspace logo is not a JPEG, PNG or WebP of at most 10 MB.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class UnsupportedLogo extends Schema.TaggedError<UnsupportedLogo>("@envoyos/home/account/UnsupportedLogo")(
  "UnsupportedLogo",
  {}
) {}
