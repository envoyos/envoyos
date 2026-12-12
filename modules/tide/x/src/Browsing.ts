/**
 * What the extension saw in X's interface: posts that stayed on screen and for how long, clicks read as what they
 * meant, how much of each video played, and browsing grouped into sessions.
 *
 * @since 0.0.1
 */
import type { BrowsingRecord } from "@envoyos/tide-domain/capture/Capture"
import type { XPostId } from "@envoyos/tide-domain/Ids"
import { type ClickKind, profileHandleOf } from "@envoyos/tide-domain/x/XAction"

type UiRecord = Extract<BrowsingRecord, { readonly kind: "ui" }>

/**
 * A click and what it meant: the post it was on (or opened), the profile or link it opened, and the words on what was
 * clicked.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Click {
  readonly kind: ClickKind
  readonly postId: XPostId | null
  readonly handle: string | null
  readonly href: string | null
  readonly label: string | null
}

const POST_IN_URL = /^https:\/\/(?:x|twitter)\.com\/[^/]+\/status\/(\d{1,20})/
const X_PAGE_URL = /^https:\/\/(?:x|twitter)\.com\/[a-z]+\/?$/

const postIn = (url: string | undefined) => (url?.match(POST_IN_URL)?.[1] ?? null) as XPostId | null

// Actions X's own requests record better (a like, a follow), and events read elsewhere (video, tab focus).
const NOT_CLICKS = new Set(["like", "unlike", "bookmark", "removeBookmark", "retweet", "unretweet", "caret", "copy"])

/**
 * What a UI record's click meant, or `undefined` for one that isn't a click tide keeps: an action X's requests record
 * (like, bookmark, follow), video playback, the tab's focus, or a button that opens nothing.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const clickOf = (record: UiRecord): Click | undefined => {
  const { action, pageUrl, post, target } = record
  const click = (kind: ClickKind, fields: Partial<Click> = {}): Click => ({
    kind,
    postId: post?.id ?? null,
    handle: null,
    href: target?.href ?? null,
    label: target?.label ?? target?.text ?? null,
    ...fields
  })

  if (NOT_CLICKS.has(action) || /^\d+-(un)?follow$/.test(action)) return undefined
  if (action.startsWith("video:") || action === "confirmationSheetConfirm" || action === "app-bar-back") {
    return undefined
  }
  if (action === "tweetText") return click("openPost")
  if (action.startsWith("tweetTextarea")) return click("replyStarted", { postId: post?.id ?? postIn(pageUrl) })
  if (action === "tweetButtonInline" || action === "tweetButton") {
    return click("postSent", { postId: postIn(pageUrl) })
  }
  if (action === "button:Share post") return click("shareOpened")
  if (action === "menu:Copy link") return click("copyLink")
  if (action.startsWith("menu:")) return click("menu", { label: action.slice("menu:".length) })
  if (action === "link:external") return click("externalLink")
  if (action === "link:internal") {
    const href = target?.href
    const opened = postIn(href)
    if (opened !== null) return click("openPost", { postId: opened })
    const profile = profileHandleOf(href)
    if (profile !== null) return click("openProfile", { handle: profile })
    // X's own pages (Home, Notifications) from its side bar: a move between pages, as its tab bar's are.
    return href !== undefined && X_PAGE_URL.test(href) ? click("navigate") : undefined
  }
  if (action.startsWith("AppTabBar_")) return click("navigate", { label: target?.label ?? action })
  if (action.startsWith("tab:")) {
    const name = action.slice("tab:".length)
    return ["blur", "focus", "hidden", "visible"].includes(name) ? undefined : click("tab", { label: name })
  }
  return undefined
}

/**
 * "Not interested" told from its menu click, which names the post.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const isNotInterested = (record: UiRecord): boolean => record.action === "menu:Not interested in this post"

/**
 * How much of a video played: the furthest point reached, its length, how often it started, and whether it ended.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface VideoWatch {
  readonly postId: XPostId
  readonly plays: number
  readonly furthestS: number
  readonly durationS: number | null
  readonly ended: boolean
}

/**
 * The videos watched in `records`, by post, in the order they first played. A pause or an end gives the position
 * reached.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const watchesOf = (records: ReadonlyArray<UiRecord>): ReadonlyArray<VideoWatch> => {
  const watches = new Map<XPostId, { plays: number; furthestS: number; durationS: number | null; ended: boolean }>()
  for (const record of records) {
    if (!record.action.startsWith("video:") || record.post === undefined) continue
    const watch = watches.get(record.post.id) ?? { plays: 0, furthestS: 0, durationS: null, ended: false }
    watches.set(record.post.id, watch)
    if (record.action === "video:play") watch.plays += 1
    if (record.action === "video:ended") watch.ended = true
    watch.furthestS = Math.max(
      watch.furthestS,
      record.positionS ?? 0,
      record.action === "video:ended" ? record.durationS ?? 0 : 0
    )
    watch.durationS = record.durationS ?? watch.durationS
  }
  return [...watches].map(([postId, watch]) => ({ postId, ...watch }))
}

/**
 * A moment of browsing, for sessions: who was signed in, when, and what it was (a page, a post read, a post engaged
 * with).
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface BrowsingMoment {
  readonly viewerId: string | null
  readonly at: number
  readonly page?: boolean
  readonly read?: string
  readonly engaged?: string
}

/**
 * Browsing grouped into sessions: from its first moment to its last, the pages opened, and the distinct posts read
 * and engaged with.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Session {
  readonly viewerId: string
  readonly start: number
  readonly end: number
  readonly pages: number
  readonly read: ReadonlyArray<string>
  readonly engaged: ReadonlyArray<string>
}

/**
 * How long without a moment ends a session: ten minutes.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const SESSION_GAP_MS = 10 * 60 * 1000

/**
 * The sessions in `moments`, per X account signed in, in time order: a gap longer than `SESSION_GAP_MS` starts a new
 * one. Signed-out moments belong to no session.
 *
 * **Example** (A gap starts a new session)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { sessionsOf } from "@envoyos/tide-x/Browsing"
 *
 * const minute = 60_000
 * const sessions = sessionsOf([
 *   { viewerId: "1", at: 0, page: true },
 *   { viewerId: "1", at: 5 * minute, read: "10" },
 *   { viewerId: "1", at: 20 * minute, page: true }
 * ])
 * assert.deepStrictEqual(sessions.map((session) => [session.start, session.end]), [[0, 5 * minute], [20 * minute, 20 * minute]])
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const sessionsOf = (moments: ReadonlyArray<BrowsingMoment>): ReadonlyArray<Session> => {
  const sessions: Array<Session> = []
  const open = new Map<string, { start: number; end: number; pages: number; read: Set<string>; engaged: Set<string> }>()
  const close = (viewerId: string) => {
    const session = open.get(viewerId)
    if (session === undefined) return
    sessions.push({ viewerId, ...session, read: [...session.read], engaged: [...session.engaged] })
    open.delete(viewerId)
  }

  for (const moment of [...moments].sort((a, b) => a.at - b.at)) {
    if (moment.viewerId === null) continue
    const current = open.get(moment.viewerId)
    if (current !== undefined && moment.at - current.end > SESSION_GAP_MS) close(moment.viewerId)
    const session = open.get(moment.viewerId) ??
      { start: moment.at, end: moment.at, pages: 0, read: new Set<string>(), engaged: new Set<string>() }
    open.set(moment.viewerId, session)
    session.end = moment.at
    if (moment.page === true) session.pages += 1
    if (moment.read !== undefined) session.read.add(moment.read)
    if (moment.engaged !== undefined) session.engaged.add(moment.engaged)
  }
  // A copy of the keys: closing a session removes it from `open`.
  for (const viewerId of Array.from(open.keys())) close(viewerId)
  return sessions.sort((a, b) => a.start - b.start)
}
