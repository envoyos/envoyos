// The mock API's plan group: week plans built as the server builds them (scheduled suggestions and posts made, with
// the posting limits' warnings), and the next good hours to post.
import { TideApi } from "@envoyos/tide-domain/Api"
import type { SuggestionId } from "@envoyos/tide-domain/Ids"
import { dayOf, weekFrom, weekOf, WeekPlan, type WeekPost } from "@envoyos/tide-domain/plan/Plan"
import { nextSlots } from "@envoyos/tide-domain/plan/Timing"
import { textOf } from "@envoyos/tide-domain/suggestions/Draft"
import { isOriginal } from "@envoyos/tide-domain/suggestions/Kinds"
import { effectiveDraft } from "@envoyos/tide-domain/suggestions/Lifecycle"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { heatmapOf, originalsAround, ownPosts, requireAccount } from "./lookups.ts"
import { Preview } from "./Preview.ts"

const DAY = 86_400_000

export const PlanGroupLive = HttpApiBuilder.group(
  TideApi,
  "plan",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview

    return handlers.handle("timing", ({ query }) =>
      Effect.gen(function*() {
        const world = preview.world
        const record = yield* requireAccount(world, query.account)
        const now = Date.now()
        const { quietHours, timeZone } = world.settings
        return nextSlots({
          now,
          days: 3,
          count: query.count ?? 3,
          heatmap: heatmapOf(record),
          others: originalsAround(world, query.account, now + DAY),
          original: isOriginal(query.kind),
          clock: { timeZone, quietHours }
        }).map((slot) => ({ at: DateTime.makeUnsafe(slot.at), activity: slot.activity }))
      })).handle("week", ({ query }) =>
        Effect.gen(function*() {
          const world = preview.world
          yield* requireAccount(world, query.account)
          const { quietHours, timeZone } = world.settings
          const days = weekFrom(query.start ?? dayOf(Date.now(), timeZone), timeZone)
          const from = days[0]!.start
          const to = days[6]!.end
          const planned: Array<WeekPost> = [
            ...world.suggestions.flatMap(({ suggestion }): ReadonlyArray<WeekPost> =>
              suggestion.accountId === query.account && suggestion.status === "scheduled" &&
                suggestion.scheduledAt !== null &&
                suggestion.scheduledAt.epochMilliseconds >= from && suggestion.scheduledAt.epochMilliseconds < to
                ? [{
                  suggestionId: suggestion.id,
                  kind: suggestion.kind,
                  text: textOf(effectiveDraft(suggestion)),
                  at: suggestion.scheduledAt.epochMilliseconds,
                  posted: false,
                  original: isOriginal(suggestion.kind)
                }]
                : []
            ),
            ...ownPosts(world, query.account).flatMap(({ card: { post } }): ReadonlyArray<WeekPost> => {
              const at = post.createdAt.epochMilliseconds
              if (at < from || at >= to || post.repostOf !== null) return []
              return [{
                suggestionId: null,
                kind: post.replyTo === null ? (post.quoteOf === null ? "post" : "quote") : "reply",
                text: post.text,
                at,
                posted: true,
                original: post.replyTo === null
              }]
            })
          ]
          return new WeekPlan({
            accountId: query.account,
            timeZone,
            days: weekOf(days, planned, { timeZone, quietHours }).map((day) => ({
              day: day.day,
              gap: day.gap,
              posts: day.posts.map((post) => ({
                suggestionId: post.suggestionId as never,
                kind: post.kind,
                text: post.text,
                at: DateTime.makeUnsafe(post.at),
                posted: post.posted,
                original: post.original,
                warnings: post.warnings,
                partOf: world.suggestions.find(({ suggestion }) => suggestion.id === post.suggestionId)?.suggestion
                  .links.flatMap((link) => link.type === "partOf" ? [link.id as SuggestionId] : []) ?? []
              }))
            }))
          })
        }))
  })
)
