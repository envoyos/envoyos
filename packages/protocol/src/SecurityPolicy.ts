/**
 * Response security policies for EnvoyOS hosts. The edge, the dev edge, the server and tests read the same strings.
 * @stability unstable
 * @since 0.0.1
 */
import { framePolicy } from "./WallpaperFrame.ts"

/**
 * A browser document served by the edge.
 * @stability unstable
 * @category policies
 * @since 0.0.1
 */
export type Surface = "home" | "auth" | "console" | "share" | "uikit" | "frame"

/**
 * Origins and inline script hashes for one served document.
 * @stability unstable
 * @category policies
 * @since 0.0.1
 */
export interface PolicyInput {
  /** The API origin, such as `https://api.example.com`. */
  readonly api: string
  /** The Home origin. The frame surface allows only this origin to embed it. */
  readonly home: string
  /** The signed object origin. Only Share reads it. */
  readonly storage?: string | undefined
  /** `'sha256-…'` sources for every inline executable script in this document. */
  readonly scripts: ReadonlyArray<string>
}

const closed = ["default-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'"]
const images = "img-src 'self' https: data: blob:"
const styles = "style-src 'self' 'unsafe-inline'"
const fonts = "font-src 'self' data:"
const manifest = "manifest-src 'self'"

// Native widget sources. A new widget feed must add its origin here.
const feeds = ["https://api.open-meteo.com", "https://api.github.com", "https://raw.githubusercontent.com"]

const sources = (directive: string, values: ReadonlyArray<string | undefined>) =>
  [directive, ...values.filter((value) => value !== undefined && value !== "")].join(" ")

/**
 * Build the Content-Security-Policy value for one surface. Only `frame` allows inline scripts by default,
 * because package code runs inside it. Every other surface allows `'self'` and the listed hashes.
 *
 * @stability unstable
 * @category policies
 * @since 0.0.1
 */
export const contentSecurityPolicy = (surface: Surface, input: PolicyInput): string => {
  if (surface === "frame") return framePolicy + "; frame-ancestors " + input.home

  const script = sources("script-src", ["'self'", ...input.scripts])
  const directives = surface === "home" ?
    [
      script,
      sources("connect-src", ["'self'", input.api, ...feeds, "blob:", "data:"]),
      images,
      styles,
      fonts,
      "media-src 'self' blob: data:",
      "worker-src 'self'",
      "frame-src 'self'",
      manifest
    ] :
    // The first setup starts on the account page and goes on to its other steps, which call the API, without a load.
    surface === "auth" ?
    [script, sources("connect-src", ["'self'", input.api]), images, styles, fonts, "media-src 'self'", manifest] :
    surface === "console" ?
    [script, sources("connect-src", ["'self'", input.api]), images, styles, fonts, manifest] :
    surface === "share" ?
    [
      script,
      sources("connect-src", ["'self'", input.api, input.storage]),
      images,
      styles,
      fonts,
      "media-src 'self'",
      manifest
    ] :
    [script, "connect-src 'self'", images, styles, fonts, manifest]

  return [...closed, ...directives].join("; ")
}

/**
 * Document policy for API and MCP responses. JSON never needs to run, embed or submit anything.
 * @stability unstable
 * @category policies
 * @since 0.0.1
 */
export const apiPolicy: string = closed.join("; ")

/**
 * Document policy for the API reference page. Its renderer is inlined, so it needs inline scripts and styles.
 * Serve it only where developer tools are on.
 *
 * @stability unstable
 * @category policies
 * @since 0.0.1
 */
export const referencePolicy: string = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "connect-src 'self'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'none'"
].join("; ")

/**
 * Strict-Transport-Security value for public hosts. Subdomains are left out on purpose: the domain may be an owner's apex.
 * @stability unstable
 * @category policies
 * @since 0.0.1
 */
export const transportSecurity = "max-age=31536000"

/**
 * Permissions-Policy value for EnvoyOS documents. Installed apps may send their own.
 * @stability unstable
 * @category policies
 * @since 0.0.1
 */
export const permissionsPolicy =
  "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), hid=(), bluetooth=()"

const executable = /^(?:module|text\/javascript|application\/javascript)?$/i

/**
 * Inline executable script bodies, in document order, exactly as a browser hashes them.
 * Scripts with `src` and data blocks such as JSON and ld+json are excluded.
 *
 * @stability unstable
 * @category policies
 * @since 0.0.1
 */
export const inlineScripts = (html: string): ReadonlyArray<string> => {
  const bodies: Array<string> = []

  for (const [, attributes = "", body = ""] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\bsrc\s*=/i.test(attributes)) continue

    const type = attributes.match(/\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i)
    if (!executable.test((type?.[1] ?? type?.[2] ?? type?.[3] ?? "").trim())) continue

    bodies.push(body)
  }

  return bodies
}
