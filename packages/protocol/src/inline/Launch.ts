/**
 * Early bootstrap request in the head of Home and Console. `Metadata` serializes {@link launch} with its source text,
 * so the function must reference nothing outside its body.
 *
 * @stability unstable
 * @since 0.0.1
 */

/**
 * Starts the bootstrap request before the app bundle loads and leaves the pending response on
 * `window.envoyosLaunch`. Loopback hosts skip it, so the preview boundary chooses whether to connect.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function launch({ url, everyPath }: { readonly url: string; readonly everyPath: boolean }) {
  if (location.hostname.endsWith("localhost") || !everyPath && location.pathname !== "/") return

  const page: Window & { envoyosLaunch?: Promise<Response | null> } = window
  page.envoyosLaunch = fetch(url, {
    credentials: "include",
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(10000)
  }).catch(() => null)
}
