/**
 * The pages of X's web app, as tide tells them apart by their path: the ones whose responses it reads, and the
 * private ones nothing is ever recorded on.
 *
 * @since 0.0.1
 */

/**
 * A kind of page tide captures on.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type PageKind =
  | "home"
  | "explore"
  | "search"
  | "notifications"
  | "post"
  | "bookmarks"
  | "likes"
  | "lists"
  | "communities"
  | "analytics"
  | "creatorStudio"
  | "articles"
  | "profile"

/**
 * Pages nothing is ever recorded on, not even which operations they call: messages, X's chat, settings, sign-in and
 * account flows, verification and payments.
 *
 * **Example** (Messages and settings are private)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { isPrivatePage } from "@envoyos/tide-x/Pages"
 *
 * assert.isTrue(isPrivatePage("/messages/123-456"))
 * assert.isTrue(isPrivatePage("/settings/account"))
 * assert.isFalse(isPrivatePage("/home"))
 * ```
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const isPrivatePage = (path: string): boolean =>
  /^\/(?:(?:messages|settings|account|login|logout)(?:\/|$)|i\/(?:chat|flow|account_access|verified|premium|money|payments|monetization|subscriptions))/
    .test(path)

// Single-segment paths of X's own that aren't profiles.
const RESERVED = new Set([
  "home",
  "explore",
  "search",
  "notifications",
  "messages",
  "settings",
  "compose",
  "i",
  "login",
  "logout",
  "signup",
  "tos",
  "privacy",
  "jobs",
  "about"
])

/**
 * The kind of page at `path` (a URL's path, without its query), or `null` for a page tide doesn't capture on.
 *
 * **Example** (A profile's tab and the Following feed)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { pageKindOf } from "@envoyos/tide-x/Pages"
 *
 * assert.strictEqual(pageKindOf("/envoy1084/media"), "profile")
 * assert.strictEqual(pageKindOf("/home"), "home")
 * assert.strictEqual(pageKindOf("/settings/account"), null)
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const pageKindOf = (path: string): PageKind | null => {
  if (isPrivatePage(path)) return null
  const segments = path.split("/").filter((segment) => segment !== "")
  const [first, second, third] = segments
  if (first === undefined) return "home"
  if (first === "home") return "home"
  if (first === "explore") return "explore"
  if (first === "search") return "search"
  if (first === "notifications") return "notifications"
  if (first === "compose" && second === "articles") return "articles"
  if (first === "i") {
    if (second === "bookmarks") return "bookmarks"
    if (second === "history" || second === "likes") return "likes"
    if (second === "lists") return "lists"
    if (second === "communities") return "communities"
    if (second === "account_analytics" || second === "analytics") return "analytics"
    if (second === "jf" && third === "creators") return "creatorStudio"
    if (second === "articles") return "articles"
    if (second === "trending") return "explore"
    return null
  }
  if (RESERVED.has(first)) return null
  if (second === "status") return "post"
  if (second === "lists") return "lists"
  return "profile"
}
