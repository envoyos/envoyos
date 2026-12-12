// What a captured record holds, read with `@envoyos/tide-x` as the server reads it: the posts, people, articles, media,
// notifications and searches in a response, the posts on screen in a `seen` record, what tide couldn't read, and
// requests on pages tide reads whose operation it doesn't know. Pure; the tally counts each
// distinct id once a day per account. Runs in the background, never in X's tab.
import { actionFailureOf } from "@envoyos/tide-x/Actions"
import { notificationsOf } from "@envoyos/tide-x/Notifications"
import { captureRule } from "@envoyos/tide-x/Operations"
import { pageKindOf } from "@envoyos/tide-x/Pages"
import { parseResponse } from "@envoyos/tide-x/Responses"
import type { Counts, DistinctKind, Viewer } from "../shared/Counts.ts"
import { isAnalytics } from "./Batches.ts"
import type { CaptureRecord } from "./Queue.ts"

/** A record's ids, by kind, each once, and the counts it adds whatever came before. */
export interface Contents {
  readonly ids: { readonly [K in DistinctKind]: ReadonlyArray<string> }
  readonly counts: Pick<Counts, "records" | "seen" | "timelines" | "analytics" | "failures" | "unknown">
  /** The signed-in account itself, when the response holds its profile (as the author of its own posts, say). */
  readonly viewer: Viewer | null
}

const NO_IDS: Contents["ids"] = { posts: [], people: [], articles: [], media: [], notifications: [], searches: [] }

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/** What `record` holds. A response that isn't a success, or isn't JSON, holds nothing but itself. */
export const contentsOf = (record: CaptureRecord): Contents => {
  const none = { records: 1, seen: 0, timelines: 0, analytics: 0, failures: 0, unknown: 0 }
  if (record.kind === "seen") return { ids: NO_IDS, counts: { ...none, seen: record.posts.length }, viewer: null }
  if (record.kind === "unknown") {
    return { ids: NO_IDS, counts: { ...none, unknown: pageKindOf(record.pagePath) === null ? 0 : 1 }, viewer: null }
  }
  if (record.kind !== "response") return { ids: NO_IDS, counts: none, viewer: null }

  const analytics = isAnalytics(record.operation) ? 1 : 0
  const ok = record.status >= 200 && record.status < 300
  const body = ok ? parseJson(record.body) : undefined
  if (body === undefined) {
    // A successful answer that isn't JSON is one tide can't read.
    return { ids: NO_IDS, counts: { ...none, analytics, failures: ok ? 1 : 0 }, viewer: null }
  }

  const parsed = parseResponse(record.operation, body)
  const failures = (captureRule(record.operation) === "parsed" ? parsed.failures.length : 0) +
    (actionFailureOf({ ...record, body }) === undefined ? 0 : 1)
  const query = record.operation === "SearchTimeline" ? record.variables?.["rawQuery"] : undefined
  const feed = parsed.entries.length > 0 && record.operation !== "SearchTimeline" &&
    record.operation !== "NotificationsTimeline"

  const once = (ids: ReadonlyArray<string>) => [...new Set(ids)]
  // X may send the same person bare in one place and with an avatar in another: the fullest is kept.
  const viewers = parsed.users.filter(({ user }) => user.id === record.viewerId)
  const viewer = viewers.find(({ user }) => user.avatarUrl !== null) ?? viewers[0]

  return {
    ids: {
      posts: once(parsed.posts.map(({ post }) => post.id)),
      people: once(parsed.users.map(({ user }) => user.id)),
      articles: once(parsed.posts.flatMap(({ post }) => post.article === null ? [] : [post.id])),
      media: once(parsed.posts.flatMap(({ post }) => post.media.map((media) => media.mediaKey))),
      notifications: once(
        record.operation === "NotificationsTimeline" ? notificationsOf(body).map(({ id }) => id) : []
      ),
      searches: typeof query === "string" && query.trim() !== "" ? [query.trim().toLowerCase()] : []
    },
    counts: { ...none, timelines: feed ? 1 : 0, analytics, failures },
    viewer: viewer === undefined ? null : { handle: viewer.user.handle, avatarUrl: viewer.user.avatarUrl }
  }
}
