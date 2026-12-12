// The mock API's activity group: what the person did on X with each account, every answer read from the account's log
// (`world/activity.ts`): the same items in order, as sessions, posts read, links opened, searches and videos.
import {
  type ActivityItem,
  OpenedLink,
  ReadPost,
  SearchDone,
  VideoWatched
} from "@envoyos/tide-domain/activity/Activity"
import { TideApi } from "@envoyos/tide-domain/Api"
import { InvalidRequest } from "@envoyos/tide-domain/Errors"
import type { AccountId } from "@envoyos/tide-domain/Ids"
import type { PostCard } from "@envoyos/tide-domain/library/PostCard"
import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { pageOf, requireAccount } from "./lookups.ts"
import { Preview } from "./Preview.ts"

/** What an action counts as engaging with a post, as on the server. */
const ENGAGING = ["like", "repost", "reply", "quote", "bookmark", "share"]

const KINDS = ["action", "read", "click", "search", "video"]

/** Posts opened this soon after a search count as opened from it, as on the server. */
const SEARCH_WINDOW_MS = 10 * 60_000

/** Posts read for less than this in all are glanced at, not read, unless the request asks for them. */
const DEFAULT_MIN_DWELL_MS = 2_000

const since = (at: DateTime.Utc, query: { readonly since?: DateTime.Utc }) =>
  query.since === undefined || at.epochMilliseconds >= query.since.epochMilliseconds

export const ActivityGroupLive = HttpApiBuilder.group(
  TideApi,
  "activity",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview
    const itemsOf = Effect.fnUntraced(function*(query: { readonly account: AccountId; readonly since?: DateTime.Utc }) {
      yield* requireAccount(preview.world, query.account)
      const log = preview.world.browsing.get(query.account)
      return {
        log,
        items: (log?.items ?? []).filter((item) => since(item.at, query))
      }
    })

    return handlers.handleAll({
      timeline: ({ query }) =>
        Effect.gen(function*() {
          const kinds = query.kinds?.split(",").map((kind) => kind.trim()).filter((kind) => kind !== "")
          if (kinds?.some((kind) => !KINDS.includes(kind))) {
            return yield* new InvalidRequest({ field: "kinds", problem: "invalid" })
          }
          const { items } = yield* itemsOf(query)
          return pageOf(items.filter((item: ActivityItem) => kinds === undefined || kinds.includes(item.kind)), query)
        }),
      sessions: ({ query }) =>
        Effect.gen(function*() {
          yield* requireAccount(preview.world, query.account)
          const sessions = preview.world.browsing.get(query.account)?.sessions ?? []
          return pageOf(sessions.filter((session) => since(session.endedAt, query)), query)
        }),
      reading: ({ query }) =>
        Effect.gen(function*() {
          const { items, log } = yield* itemsOf(query)
          const engagedIds = new Set(
            (log?.items ?? []).flatMap((item) =>
              item.kind === "action" && ENGAGING.includes(item.action) && item.post !== null ? [item.post.post.id] : []
            )
          )
          const posts = new Map<string, ReadPost>()
          for (const item of items) {
            if (item.kind !== "read" || item.post === null) continue
            const known = posts.get(item.post.post.id)
            // Items run newest first, so the first read of a post is its last.
            posts.set(
              item.post.post.id,
              new ReadPost({
                card: item.post,
                dwellMs: (known?.dwellMs ?? 0) + item.dwellMs,
                views: (known?.views ?? 0) + 1,
                lastReadAt: known?.lastReadAt ?? item.at,
                engaged: engagedIds.has(item.post.post.id)
              })
            )
          }
          const read = [...posts.values()].filter((each) => each.dwellMs >= (query.minDwell ?? DEFAULT_MIN_DWELL_MS))
          return pageOf(read, query)
        }),
      links: ({ query }) =>
        Effect.gen(function*() {
          const { items } = yield* itemsOf(query)
          const opened = items.flatMap((item) =>
            item.kind === "click" && item.click === "externalLink"
              ? [
                new OpenedLink({
                  href: item.href ?? item.post?.post.card?.url ?? "",
                  at: item.at,
                  post: item.post,
                  linkCard: item.post?.post.card ?? null
                })
              ]
              : []
          )
          return pageOf(opened, query)
        }),
      searches: ({ query }) =>
        Effect.gen(function*() {
          const { items } = yield* itemsOf(query)
          const searches = items.flatMap((item, index) => {
            if (item.kind !== "search") return []
            // Newest first: what came after the search is before it in the list, until the next search.
            const opened = new Map<string, PostCard>()
            for (let later = index - 1; later >= 0; later--) {
              const next = items[later]!
              if (
                next.at.epochMilliseconds - item.at.epochMilliseconds > SEARCH_WINDOW_MS || next.kind === "search"
              ) break
              if (next.kind === "click" && next.click === "openPost" && next.post !== null) {
                opened.set(next.post.post.id, next.post)
              }
            }
            return [
              new SearchDone({ query: item.query, product: item.product, at: item.at, opened: [...opened.values()] })
            ]
          })
          return pageOf(searches, query)
        }),
      videos: ({ query }) =>
        Effect.gen(function*() {
          const { items } = yield* itemsOf(query)
          const watched = items.flatMap((item) =>
            item.kind === "video"
              ? [
                new VideoWatched({
                  post: item.post,
                  at: item.at,
                  plays: item.plays,
                  furthestS: item.furthestS,
                  durationS: item.durationS,
                  ended: item.ended
                })
              ]
              : []
          )
          return pageOf(watched, query)
        })
    })
  })
)
