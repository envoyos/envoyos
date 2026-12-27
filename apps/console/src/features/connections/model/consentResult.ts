/**
 * The owner's message for the result code a provider's sign-in page returns with.
 * @stability unstable
 * @since 0.0.1
 */

const results: Record<string, { readonly message: string; readonly failed: boolean }> = {
  connected: { message: "Account connected.", failed: false },
  cancelled: { message: "Sign-in was cancelled, so nothing was connected.", failed: true },
  expired: { message: "Sign-in took too long. Connect the account again.", failed: true },
  incomplete: { message: "Not everything was allowed. Connect again and allow every request.", failed: true },
  mismatch: {
    message: "That was a different account. Reconnect with the same one, or connect it as a new account.",
    failed: true
  },
  failed: { message: "The account couldn’t be connected. Try again in a moment.", failed: true }
}

/**
 * The result in the accounts page's address. An unknown code reads as a failure, so a crafted link cannot place text
 * on the page. `undefined` when no sign-in returned.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function consentResult(search: URLSearchParams) {
  const code = search.get("google") ?? search.get("oauth")
  if (code === null) return undefined

  return Object.hasOwn(results, code) ? results[code] : results.failed
}
