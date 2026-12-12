// The mock API's reads of what was captured: posts (search, detail, thread, feed, trending, saved) and the
// mentions (replies, mentions and quotes, X's notifications). People are `people.ts`.
import { TideApi } from "@envoyos/tide-domain/Api"
import { NotFound } from "@envoyos/tide-domain/Errors"
import type { AccountId } from "@envoyos/tide-domain/Ids"
import { FeedEntry, PostDetail, SavedPost, Thread, TrendingPost } from "@envoyos/tide-domain/library/PostCard"
import { growthOf } from "@envoyos/tide-domain/posts/Growth"
import type { XUser } from "@envoyos/tide-domain/x/XUser"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as Layer from "effect/Layer"
import { activityByPost, type PostActivity } from "../world/activityLog.ts"
import type { PostRecord } from "../world/posts.ts"
import { sightingsOf } from "../world/sightings.ts"
import type { World } from "../world/World.ts"
import { capturedFor, pageOf, requireAccount } from "./lookups.ts"
import { Preview } from "./Preview.ts"

const growthOfRecord = ({ metrics }: PostRecord) => {
  const point = (index: number) => {
    const snapshot = metrics.at(index)!
    return { ...snapshot, at: snapshot.at.epochMilliseconds }
  }
  return metrics.length < 2 ? null : growthOf(point(0), point(-1)) ?? null
}

// What each of `accounts` did to a post, from their logs (every account's when none is named).
const didOf = (world: World, account: AccountId | undefined) => {
  const logs = [...world.browsing].flatMap(([id, log]) => account === undefined || id === account ? [log] : [])
  return (postId: string, did: keyof PostActivity) =>
    logs.some((log) => activityByPost(log).get(postId)?.[did] === true)
}

// The accounts that bookmarked a post, in the order the person has them.
const bookmarkedBy = (world: World, postId: string) =>
  world.accounts.flatMap(({ account }) => {
    const log = world.browsing.get(account.id)
    return log !== undefined && activityByPost(log).get(postId)?.bookmarked === true ? [account.id] : []
  })

const since = (at: number, query: { readonly since?: DateTime.Utc }) =>
  query.since === undefined || at >= query.since.epochMilliseconds

const LibraryHandlers = HttpApiBuilder.group(
  TideApi,
  "library",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview
    const find = (id: string) => {
      const record = preview.world.posts.get(id)
      return record === undefined ? Effect.fail(new NotFound({ resource: "post", id })) : Effect.succeed(record)
    }

    return handlers.handleAll({
      search: ({ query }) =>
        Effect.gen(function*() {
          const world = preview.world
          if (query.account !== undefined) yield* requireAccount(world, query.account)
          const q = query.q?.toLowerCase()
          const did = didOf(world, query.account)
          const items = [...world.posts.values()]
            .filter(({ card, seenBy, surface }) =>
              (query.account === undefined || seenBy.includes(query.account)) &&
              (q === undefined || card.post.text.toLowerCase().includes(q)) &&
              (query.author === undefined || card.author?.handle === query.author.replace(/^@/, "")) &&
              (query.from === undefined || card.post.createdAt.epochMilliseconds >= query.from.epochMilliseconds) &&
              (query.to === undefined || card.post.createdAt.epochMilliseconds < query.to.epochMilliseconds) &&
              (query.media === undefined ||
                card.post.media.some((media) => query.media === "any" || media.kind === query.media)) &&
              (query.minLikes === undefined || card.post.counts.likes >= query.minLikes) &&
              (query.surface === undefined || surface === query.surface) &&
              (query.did === undefined || did(card.post.id, query.did))
            )
            .sort((a, b) => b.card.post.createdAt.epochMilliseconds - a.card.post.createdAt.epochMilliseconds)
            .map((record) => record.card)
          return pageOf(items, query)
        }),
      get: ({ params }) =>
        Effect.gen(function*() {
          const record = yield* find(params.id)
          return new PostDetail({
            card: record.card,
            metrics: record.metrics,
            sightings: sightingsOf(record, preview.world.now),
            states: record.seenBy.map((accountId) => {
              const log = preview.world.browsing.get(accountId)
              const state = log === undefined ? undefined : activityByPost(log).get(params.id)
              return {
                accountId,
                liked: state?.liked === true,
                bookmarked: state?.bookmarked === true,
                reposted: state?.reposted === true
              }
            }),
            growth: growthOfRecord(record)
          })
        }),
      thread: ({ params }) =>
        Effect.gen(function*() {
          const record = yield* find(params.id)
          const conversation = record.card.post.conversationId ?? record.card.post.id
          const posts = [...preview.world.posts.values()]
            .filter(({ card }) => (card.post.conversationId ?? card.post.id) === conversation)
            .sort((a, b) => a.card.post.createdAt.epochMilliseconds - b.card.post.createdAt.epochMilliseconds)
          const participants = new Map<string, XUser>()
          for (const { card } of posts) if (card.author !== null) participants.set(card.author.id, card.author)
          return new Thread({
            conversationId: conversation,
            posts: posts.map(({ card }) => card),
            participants: [...participants.values()],
            accounts: [...new Set(posts.flatMap(({ own }) => own === null ? [] : [own]))]
          })
        }),
      feed: ({ query }) =>
        Effect.gen(function*() {
          yield* requireAccount(preview.world, query.account)
          const items = capturedFor(preview.world, query.account)
            .filter((record) =>
              record.own === null && record.surface !== "notifications" &&
              (query.surface === undefined || record.surface === query.surface) &&
              since(record.seenAt, query)
            )
            .map((record, position) =>
              new FeedEntry({
                card: record.card,
                surface: record.surface,
                position,
                promoted: position === 4,
                socialContext: position === 2 ? "Ana Ruiz liked" : null,
                at: DateTime.makeUnsafe(record.seenAt)
              })
            )
          return pageOf(items, query)
        }),
      trending: ({ query }) =>
        Effect.gen(function*() {
          yield* requireAccount(preview.world, query.account)
          return capturedFor(preview.world, query.account).flatMap((record) => {
            const growth = record.own === null ? growthOfRecord(record) : null
            return growth === null ? [] : [new TrendingPost({ card: record.card, growth })]
          }).sort((a, b) => b.growth.engagementsPerHour - a.growth.engagementsPerHour)
        }),
      saved: ({ query }) =>
        Effect.sync(() => {
          const world = preview.world
          // Bookmarked on X by some account, or remembered in memory; the newest post first.
          const items = [...world.posts.values()]
            .flatMap((record) => {
              const bookmarkers = bookmarkedBy(world, record.card.post.id)
              const remembered =
                world.memory.filter(({ entry }) =>
                  entry.status === "active" && entry.scope === "post" && entry.postId === record.card.post.id
                ).length
              return bookmarkers.length === 0 && remembered === 0
                ? []
                : [{ record, saved: new SavedPost({ card: record.card, bookmarkedBy: bookmarkers, remembered }) }]
            })
            .sort((a, b) =>
              b.record.card.post.createdAt.epochMilliseconds - a.record.card.post.createdAt.epochMilliseconds
            )
            .map(({ saved }) => saved)
          return pageOf(items, query)
        })
    })
  })
)

const MentionsHandlers = HttpApiBuilder.group(
  TideApi,
  "mentions",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview
    const of = <A extends { readonly at: DateTime.Utc }>(
      by: Map<AccountId, ReadonlyArray<A>>,
      account: AccountId,
      query: { readonly since?: DateTime.Utc }
    ) => (by.get(account) ?? []).filter((item) => since(item.at.epochMilliseconds, query))

    return handlers.handleAll({
      mentions: ({ query }) =>
        Effect.gen(function*() {
          yield* requireAccount(preview.world, query.account)
          const items = of(preview.world.mentions, query.account, query).filter((mention) =>
            query.unanswered === undefined || mention.answered === (query.unanswered === "false")
          )
          return pageOf(items, query)
        }),
      notifications: ({ query }) =>
        Effect.gen(function*() {
          yield* requireAccount(preview.world, query.account)
          return pageOf(of(preview.world.notifications, query.account, query), query)
        })
    })
  })
)

export const LibraryGroupsLive = Layer.mergeAll(LibraryHandlers, MentionsHandlers)
