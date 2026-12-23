/**
 * Whether this tab had a signed-in session. When the cookie expires or the grant is revoked, Home falls back to the
 * local desktop, which looks like the owner's widgets and shortcuts vanished. The marker lets it say the session ended.
 * It lives in the tab's session storage and holds no identity.
 * @stability unstable
 * @since 0.0.1
 */
const key = "home.session.signedIn"

const attempt = <A>(work: () => A, fallback: A) => {
  try {
    return work()
  } catch {
    // Storage blocked by the browser: Home then shows the local desktop without the notice.
    return fallback
  }
}

/**
 * Note that this tab is signed in.
 * @stability unstable
 * @category storage
 * @since 0.0.1
 */
export const markSignedIn = () => attempt(() => sessionStorage.setItem(key, "1"), undefined)

/**
 * Forget the mark, after a deliberate sign-out or once the owner acted on the notice.
 * @stability unstable
 * @category storage
 * @since 0.0.1
 */
export const forgetSignedIn = () => attempt(() => sessionStorage.removeItem(key), undefined)

/**
 * Whether this tab was signed in before.
 * @stability unstable
 * @category storage
 * @since 0.0.1
 */
export const wasSignedIn = () => attempt(() => sessionStorage.getItem(key) === "1", false)
