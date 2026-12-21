/**
 * Infrastructure checks distinguish disabled providers from broken configurations.
 * @stability unstable
 * @since 0.0.1
 */

/** @internal */
export function providerNeedsAttention(check: { readonly status?: unknown }) {
  return check.status === "Invalid" || check.status === "Unavailable" || check.status === "Incomplete"
}
