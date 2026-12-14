/**
 * Messages for the result code that the Google callback appends to the accounts page.
 * @stability unstable
 * @since 0.0.1
 */

const results: Record<string, { readonly message: string; readonly failed: boolean }> = {
  connected: { message: "Google account connected.", failed: false },
  cancelled: { message: "Google connection cancelled. No account was added.", failed: true },
  signin: {
    message: "Your session ended before Google finished. Sign in, then connect the account again.",
    failed: true
  },
  expired: { message: "The Google sign-in link expired. Start the connection again.", failed: true },
  incomplete: {
    message: "Google didn’t grant offline access or the selected permissions. Connect again and allow every request.",
    failed: true
  },
  mismatch: {
    message: "A different Google account signed in. Reconnect with the original account or add a new connection.",
    failed: true
  },
  failed: { message: "Couldn’t connect the Google account. Try again in a moment.", failed: true }
}

/**
 * Look up a known result code. Unknown codes return `undefined`, so a crafted link cannot place text on the page.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function googleResult(code: string | null) {
  return code !== null && Object.hasOwn(results, code) ? results[code] : undefined
}
