/**
 * Infrastructure checks distinguish disabled providers from broken configurations.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * Whether a provider check failed, as opposed to a provider that is off.
 * @internal
 */
export function providerNeedsAttention(check: { readonly status?: unknown }) {
  return check.status === "Invalid" || check.status === "Unavailable" || check.status === "Incomplete"
}
