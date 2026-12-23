/**
 * Inbound request body admission decided from headers alone.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { appCookie } from "@envoyos/identity/Sessions"
import { maxBytes as wallpaperBytes } from "@envoyos/protocol/WallpaperArchive"
import { isPreferenceKey, preferenceBytes } from "@envoyos/settings/Definitions"
import type { HttpServerRequest } from "effect/http"

const generation = /^\/[a-z][a-z0-9-]*\/ai\/(?:generate|structured|stream|prompt|grounded)$/
const bearer = /^Bearer [\w.-]{32,256}$/
// A grant is base64url of a 12-byte IV, the sealed JSON and a 16-byte tag.
const signedGrant = /^[\w-]{38,2048}$/
const mebibyte = 1024 * 1024

/**
 * The body a route may read and the bytes it takes from the process body budget.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface BodyAdmission {
  /** Bytes the route may read. */
  readonly limit: number
  /** Bytes taken from the process-wide body budget while the request runs. Zero takes nothing. */
  readonly reserve: number
}

/**
 * Decides a body limit from the request line and headers without reading the body.
 *
 * A route's large limit applies only when the request carries that route's credential form, such as a
 * bearer token or the app's session cookie. Anything else may send 64 KiB. Returns `"TooLarge"` when
 * the declared `content-length` exceeds the limit. The credential itself is checked later by the route.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const bodyAdmission = (
  request: HttpServerRequest.HttpServerRequest,
  app = "system"
): BodyAdmission | "TooLarge" => {
  const [path, query = ""] = request.url.split("?")
  const { headers, method } = request
  const session = (name: string) => request.cookies[appCookie(name)] !== undefined
  const token = bearer.test(headers.authorization ?? "")
  const prefix = "/" + app + "/settings/"

  const limit = (path === "/installed/session" || path === "/installed/worker") && token &&
      headers.cookie === undefined && headers.origin === undefined
    ? 8 * mebibyte
    : generation.test(path) && (session(app) || token)
    ? 13 * mebibyte
    : path === "/public/files" && method === "PUT" && signedGrant.test(new URLSearchParams(query).get("grant") ?? "")
    ? 5 * mebibyte
    : path === "/system/wallpapers" && method === "POST" && session("system")
    ? wallpaperBytes
    : path === "/system/application-host" && session("system")
    ? 256 * 1024
    // Allow room for the scope, revision and version around the preference values.
    : method === "POST" && path.startsWith(prefix) && isPreferenceKey(app, path.slice(prefix.length)) && session(app)
    ? preferenceBytes + 1024
    // A browser telemetry batch holds at most 16 observations, which fit with room to spare.
    : path === "/telemetry/browser" || path === "/system/telemetry/browser"
    ? 16 * 1024
    : 64 * 1024

  const declared = headers["content-length"]
  const length = declared === undefined ? undefined : Number(declared)

  if (length !== undefined && !(length <= limit)) return "TooLarge"

  // Without a declared length or chunked encoding the request has no body.
  const reserve = length ?? (headers["transfer-encoding"] === undefined ? 0 : limit)

  // The wallpaper route proves the full session before reading and runs at most two uploads.
  return { limit, reserve: path === "/system/wallpapers" ? 0 : reserve }
}
