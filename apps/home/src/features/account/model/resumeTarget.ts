/**
 * Where the browser goes once an account ceremony finishes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { origins } from "@envoyos/react/Branding"

/**
 * The address that exchanges the Home cookie for an API grant and ends on the desktop, or on Console.
 *
 * @stability unstable
 * @category routing
 * @since 0.0.1
 */
export const homeSignIn = (destination: "home" | "console" = "home") =>
  origins("home").api + "/system/login?destination=" + destination

/**
 * The page to open next, or `undefined` to stay. An authorization request (`?continue=`) resumes first. Otherwise a
 * direct sign-in exchanges the Home cookie for an API grant at `/system/login`, for Console when
 * `?destination=console` and for Home otherwise.
 *
 * @stability unstable
 * @category routing
 * @since 0.0.1
 */
export function resumeTarget(search: string, openHome: boolean) {
  const parameters = new URLSearchParams(search)
  const state = parameters.get("continue")
  if (state) return "/auth/authorize?state=" + encodeURIComponent(state)
  if (!openHome) return undefined

  return homeSignIn(parameters.get("destination") === "console" ? "console" : "home")
}

/**
 * Whether an authorization request waits for this sign-in.
 *
 * @stability unstable
 * @category routing
 * @since 0.0.1
 */
export const continuesAuthorization = (search: string) => !!new URLSearchParams(search).get("continue")
