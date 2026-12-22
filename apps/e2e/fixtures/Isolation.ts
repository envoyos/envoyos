/**
 * Records every request a preview must never send, so a preview page cannot reach a live service unnoticed.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { type BrowserContext, type Page, type Request, test as base } from "@playwright/test"

import { environment } from "./Environment.ts"
import { origins, previewOrigins } from "./Origins.ts"
import { policyTest } from "./Policy.ts"

// Resource types a browser loads to render a page. Every other type, such as fetch, xhr, eventsource, ping
// (sendBeacon) or websocket, is a call the page makes on purpose and is live whatever its origin.
const staticTypes = new Set(["document", "script", "stylesheet", "image", "font", "media", "manifest"])

// Core API paths. Entries ending in "/" match any path below them; the others also match the exact path, so
// Home's `/auth` page stays local while `/auth/...` does not.
const corePaths = [
  "/system/",
  "/identity/",
  "/storage/",
  "/auth/",
  "/login",
  "/callback",
  "/search",
  "/installed/",
  "/live",
  "/public/branding/"
]

// Origins that only serve live data. A navigation to one of them never makes it the page origin.
const services = new Set([origins.api, origins.api.replace("api.", "storage.")])

const stack = new URL(origins.api.replace("api.", ""))

// With `TEST_PREVIEW_DEV`, the apps' Vite dev servers are stack sites too.
const devSites = new Set(environment.previewDev ? Object.values(previewOrigins) : [])

const matchesEntry = (url: string, entry: string) =>
  url === entry || ["/", "?", "#"].some((separator) => url.startsWith(entry + separator))

const isCorePath = (path: string) =>
  corePaths.some((prefix) => prefix.endsWith("/") ? path.startsWith(prefix) : matchesEntry(path, prefix))

/**
 * Returns whether a request from a page on `pageOrigin` would reach a live service.
 *
 * This is an allowlist. A request is local only when it is a `data:` or `blob:` URL, matches an `allowed`
 * entry, or is a GET or HEAD for a static resource on the page's own origin outside the Core API paths. An
 * `allowed` entry is an origin or URL prefix and matches the exact URL or anything below it.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export function isLive(request: Request, pageOrigin: string, allowed: ReadonlyArray<string>): boolean {
  const url = new URL(request.url())

  if (url.protocol === "data:" || url.protocol === "blob:") return false
  if (allowed.some((entry) => matchesEntry(request.url(), entry))) return false

  const method = request.method()
  if (method !== "GET" && method !== "HEAD") return true
  if (!staticTypes.has(request.resourceType())) return true
  if (url.origin !== pageOrigin) return true

  return isCorePath(url.pathname)
}

/**
 * Live requests recorded in one browser context.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface LiveRequests {
  /** Each live request and WebSocket seen so far, as `METHOD resourceType URL`, without the allowed ones. */
  readonly requests: ReadonlyArray<string>
  /** Allowed URLs or origins, each with the reason the test gave. */
  readonly allowed: ReadonlyMap<string, string>
  /** Accepts live requests to `entry` for this recorder. State why the test needs it. */
  readonly allow: (entry: string, reason: string) => void
}

// A navigation turns its target into the page, so a document on a stack site sets the page origin. Navigating to
// a live service or an outside host keeps the old origin and therefore counts as live.
const pageOriginOf = (request: Request) => {
  if (request.serviceWorker()) return "null"

  const target = new URL(request.url())
  const site = target.hostname === stack.hostname || target.hostname.endsWith("." + stack.hostname)
  const opensSite = site && target.port === stack.port && !services.has(target.origin) || devSites.has(target.origin)

  if (request.isNavigationRequest() && opensSite) return target.origin

  return new URL(request.frame().url()).origin
}

/**
 * Starts recording live requests and WebSockets from every page in `context`, including popups opened later.
 *
 * Requests answered by `page.route` are recorded too: the page still tried to send them. Block service workers in
 * the context, since a worker's requests bypass these listeners.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function recordLiveRequests(
  context: BrowserContext,
  options?: { readonly allow?: ReadonlyArray<string> }
): LiveRequests {
  const allowed = new Map((options?.allow ?? []).map((entry) => [entry, "allowed by the recorder options"]))
  const seen: Array<{ readonly request: Request; readonly pageOrigin: string }> = []
  const sockets: Array<string> = []

  const watchSockets = (page: Page) => {
    page.on("websocket", (socket) => sockets.push(socket.url()))
  }

  context.on("request", (request) => seen.push({ request, pageOrigin: pageOriginOf(request) }))
  context.on("page", watchSockets)
  context.pages().forEach(watchSockets)

  return {
    get requests() {
      const entries = [...allowed.keys()]

      return [
        ...seen
          .filter(({ pageOrigin, request }) => isLive(request, pageOrigin, entries))
          .map(({ request }) => request.method() + " " + request.resourceType() + " " + request.url()),
        ...sockets
          .filter((url) => !entries.some((entry) => matchesEntry(url, entry)))
          .map((url) => "GET websocket " + url)
      ]
    },
    allowed,
    allow: (entry, reason) => {
      allowed.set(entry, reason)
    }
  }
}

/**
 * Playwright `test` for preview screens. It blocks service workers, records every page in the test's context and
 * fails after the body if a live request or WebSocket was recorded. Use `liveRequests.allow` for a fixture origin
 * the test needs, with the reason. It also fails on Content-Security-Policy violations, as `policyTest` does.
 *
 * @stability unstable
 * @category tests
 * @since 0.0.1
 */
export const previewTest = policyTest.extend<{ liveRequests: LiveRequests }>({
  serviceWorkers: "block",
  liveRequests: [async ({ context }, use, testInfo) => {
    const recorder = recordLiveRequests(context)
    // Vite's dev servers keep a hot-reload socket open. It reaches the dev server, never a live API.
    if (environment.previewDev) {
      for (const origin of Object.values(previewOrigins)) {
        recorder.allow(origin.replace("http", "ws"), "the Vite dev server's hot-reload socket")
      }
    }

    await use(recorder)

    for (const [entry, reason] of recorder.allowed) {
      testInfo.annotations.push({ type: "live request allowed", description: entry + ": " + reason })
    }
    base.expect(recorder.requests, "A preview sent live requests").toEqual([])
  }, { auto: true }]
})
