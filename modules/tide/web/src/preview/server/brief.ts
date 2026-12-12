// The mock API's morning brief: an account's day from what the world holds, with the sections the server computes and
// the last finished cycle's summary.
import { TideApi } from "@envoyos/tide-domain/Api"
import { BriefFacts, type BriefSection } from "@envoyos/tide-domain/brief/Brief"
import type { AccountId } from "@envoyos/tide-domain/Ids"
import { dayOf } from "@envoyos/tide-domain/plan/Plan"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import type { World } from "../world/World.ts"
import { capturedFor, ownPosts, requireAccount } from "./lookups.ts"
import { Preview } from "./Preview.ts"

const factsOf = (world: World, account: AccountId, day: string): BriefFacts => {
  const captured = capturedFor(world, account)
  const waiting = world.suggestions.filter(({ suggestion }) =>
    suggestion.accountId === account && (suggestion.status === "proposed" || suggestion.status === "kept")
  )
  const best =
    ownPosts(world, account).toSorted((a, b) => (b.card.post.counts.views ?? 0) - (a.card.post.counts.views ?? 0))[0]
  const last = world.cycles.find((cycle) => cycle.status === "finished" && cycle.summary !== null)
  const sections: Array<BriefSection> = [
    {
      kind: "read",
      title: "Worth reading",
      items: captured.filter((record) => record.own === null && record.surface !== "notifications").slice(0, 3).map((
        { card }
      ) => ({ text: card.post.text.slice(0, 200), postId: card.post.id }))
    },
    {
      kind: "people",
      title: "Waiting for an answer",
      items: (world.mentions.get(account) ?? []).filter((mention) => !mention.answered).map((mention) => ({
        text: `@${mention.card.author?.handle ?? "someone"}: ${mention.card.post.text.slice(0, 160)}`,
        postId: mention.card.post.id
      }))
    },
    {
      kind: "results",
      title: "Your posts",
      items: best === undefined ? [] : [{
        text: `Your best post this week reached ${(best.card.post.counts.views ?? 0).toLocaleString("en")} people.`,
        postId: best.card.post.id
      }]
    },
    {
      kind: "waiting",
      title: "Waiting for you",
      items: waiting.length === 0 ? [] : [{
        text: `${waiting.length} suggestion${waiting.length === 1 ? "" : "s"} to review`,
        suggestionId: waiting[0]!.suggestion.id
      }]
    }
  ]
  return new BriefFacts({
    accountId: account,
    day,
    sections: sections.filter((section) => section.items.length > 0),
    lastCycle: last?.finishedAt == null || last.summary === null
      ? null
      : { id: last.id, finishedAt: last.finishedAt, summary: last.summary }
  })
}

export const BriefGroupLive = HttpApiBuilder.group(
  TideApi,
  "brief",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview

    return handlers.handleAll({
      get: ({ query }) =>
        Effect.gen(function*() {
          const world = preview.world
          yield* requireAccount(world, query.account)
          return factsOf(world, query.account, query.day ?? dayOf(Date.now(), world.settings.timeZone))
        })
    })
  })
)
