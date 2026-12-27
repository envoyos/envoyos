/**
 * The page to come back to after the browser leaves for a sign-in: the owner's own, or a provider's account.
 * @stability unstable
 * @since 0.0.1
 */

type Reason = "login" | "provider"

const key = (reason: Reason) => "envoyos.return." + reason

// A path on this origin. A second slash or a backslash would name another host.
const local = /^\/(?!\/)[^\s\\]*$/

/**
 * The path of the page this tab shows, with its query and fragment.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const currentPath = () => location.pathname + location.search + location.hash

/**
 * Remember `path` in this tab for 15 minutes. Without a path, forget the remembered one.
 * @stability unstable
 * @category storage
 * @since 0.0.1
 */
export const rememberReturn = (reason: Reason, path?: string) => {
  try {
    if (path && local.test(path)) sessionStorage.setItem(key(reason), String(Date.now() + 900_000) + " " + path)
    else sessionStorage.removeItem(key(reason))
  } catch {
    // Browsers may block session storage. The owner then lands on the first page.
  }
}

/**
 * The remembered path, if it has not expired.
 * @stability unstable
 * @category storage
 * @since 0.0.1
 */
export const returnPath = (reason: Reason) => {
  try {
    const [expires, path] = (sessionStorage.getItem(key(reason)) ?? "").split(" ")

    return path && Number(expires) > Date.now() && local.test(path) ? path : undefined
  } catch {
    return undefined
  }
}

/**
 * Take the page the owner signed in from. Every sign-in lands on `/`, so any other page is where the owner meant to
 * go and answers `undefined`.
 * @stability unstable
 * @category storage
 * @since 0.0.1
 */
export const takeSignInReturn = () => {
  if (currentPath() !== "/") return undefined

  const path = returnPath("login")
  rememberReturn("login")

  return path
}
