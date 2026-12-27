/**
 * Console sends the owner only to a provider sign-in page it can trust.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"

/**
 * The API answered with a sign-in URL that is not HTTPS, carries credentials or leaves the reviewed origin.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class UntrustedConsentUrl extends Schema.TaggedError<UntrustedConsentUrl>()("UntrustedConsentUrl", {}) {}

/**
 * Accept `url` only over HTTPS, without credentials and on the origin of `reviewed`. A `reviewed` value that is not a
 * URL fails too, so a missing review never widens the check. Without `reviewed`, any HTTPS origin passes: a
 * reconnection reuses the stored provider, which the owner reviewed when they first connected. Console's own origin,
 * `own`, always passes: the preview signs in at once and comes straight back.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const consentUrl = (
  url: string,
  reviewed?: string,
  own: string | undefined = globalThis.location?.origin
): Effect.Effect<string, UntrustedConsentUrl> => {
  const consent = URL.parse(url)
  if (consent && !consent.username && !consent.password && consent.origin === own) return Effect.succeed(consent.href)

  const trusted = reviewed === undefined || URL.parse(reviewed)?.origin === consent?.origin

  if (!consent || consent.protocol !== "https:" || consent.username || consent.password || !trusted) {
    return Effect.fail(new UntrustedConsentUrl())
  }

  return Effect.succeed(consent.href)
}
