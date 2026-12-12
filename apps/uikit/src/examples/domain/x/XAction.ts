/**
 * What a user did on X with one of their accounts, and what they did in X's interface around it.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"

/**
 * Something done on X: posting (a post, a reply, a quote), liking, reposting, bookmarking, following, sharing, deleting
 * a post, or telling X "not interested", and their undoing.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ActionKind = Schema.Literals([
  "post",
  "reply",
  "quote",
  "like",
  "unlike",
  "repost",
  "unrepost",
  "bookmark",
  "unbookmark",
  "follow",
  "unfollow",
  "share",
  "deletePost",
  "notInterested"
]).pipe(Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/x/XAction/ActionKind" }))

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export type ActionKind = typeof ActionKind.Type

/**
 * A click in X's interface that isn't an action on X itself: opening a post or a profile, following a link out,
 * starting or sending a reply, copying a post's link, opening a menu, moving between X's pages and tabs.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ClickKind = Schema.Literals([
  "openPost",
  "openProfile",
  "externalLink",
  "replyStarted",
  "postSent",
  "shareOpened",
  "copyLink",
  "menu",
  "navigate",
  "tab"
]).pipe(Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/x/XAction/ClickKind" }))

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export type ClickKind = typeof ClickKind.Type

// X's own pages at the top level, which look like a handle in a link but aren't one.
const X_PAGES = new Set([
  "home",
  "explore",
  "notifications",
  "messages",
  "search",
  "settings",
  "compose",
  "bookmarks",
  "lists",
  "communities",
  "premium",
  "jobs",
  "grok",
  "i",
  "tos",
  "privacy"
])

const PROFILE_LINK = /^https:\/\/(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/?$/

/**
 * The handle a link to a profile on X opens, or `null` for any other link, X's own pages (`/home`,
 * `/notifications`) among them.
 *
 * **Example** (A profile, and X's home)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { profileHandleOf } from "./XAction.ts"
 *
 * assert.strictEqual(profileHandleOf("https://x.com/mira_builds"), "mira_builds")
 * assert.strictEqual(profileHandleOf("https://x.com/home"), null)
 * ```
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const profileHandleOf = (href: string | null | undefined): string | null => {
  const handle = href?.match(PROFILE_LINK)?.[1]
  return handle === undefined || X_PAGES.has(handle.toLowerCase()) ? null : handle
}
