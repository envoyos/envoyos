/**
 * Whether a passkey worked in this browser before. Sign-in then offers the passkey first and the password second.
 * It lives in local storage, holds no identity, and only changes the order of two buttons.
 * @stability unstable
 * @since 0.0.1
 */
const key = "home.passkey.used"

/**
 * Note that a passkey was used or created here.
 * @stability unstable
 * @category storage
 * @since 0.0.1
 */
export function markPasskey() {
  try {
    localStorage.setItem(key, "1")
  } catch {
    // Storage blocked by the browser: sign-in then keeps the password first.
  }
}

/**
 * Whether a passkey was used or created here before.
 * @stability unstable
 * @category storage
 * @since 0.0.1
 */
export function passkeyUsed() {
  try {
    return localStorage.getItem(key) === "1"
  } catch {
    return false
  }
}
