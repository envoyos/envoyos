/**
 * Failures the browser raises during an account ceremony. The server's refusals arrive as the `@envoyos/sdk/Errors`
 * the identity endpoints declare.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * The person closed or timed out the browser's passkey prompt (`NotAllowedError` or `AbortError`).
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class CeremonyCancelled extends Schema.TaggedError<CeremonyCancelled>(
  "@envoyos/home/account/CeremonyCancelled"
)("CeremonyCancelled", {}) {}

/**
 * The browser returned no passkey, or could not read the server's WebAuthn options.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class PasskeyRequired extends Schema.TaggedError<PasskeyRequired>(
  "@envoyos/home/account/PasskeyRequired"
)("PasskeyRequired", {}) {}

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
