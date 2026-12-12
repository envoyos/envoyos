import { NotFound } from "@envoyos/tide-domain/Errors"
import { MemoryEventId, SuggestionEventId, SuggestionId, type UserId, XPostId } from "@envoyos/tide-domain/Ids"
import type { Evidence } from "@envoyos/tide-domain/memory/Memory"
import { and, eq } from "drizzle-orm"
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import type { Executor } from "../../platform/db/Database.ts"
import { posts } from "../posts/tables.ts"
import { suggestionEvents, suggestions } from "../suggestions/tables.ts"
import { memoryEvents } from "./tables.ts"

/**
 * Checks that each piece of evidence naming one of tide's records names one of the user's own: a suggestion, a
 * captured post, a suggestion or memory event. Anything else is `NotFound { evidence }`, an id of the wrong shape
 * included. Messages and stats name nothing tide stores yet, so they pass.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const checkEvidence = Effect.fnUntraced(
  function*(executor: Executor, userId: UserId, evidence: ReadonlyArray<Evidence>) {
    const user = userId as `user_${string}`
    for (const item of evidence) {
      const id = item.id
      if (id === undefined || item.type === "message" || item.type === "stat") continue
      const found = item.type === "suggestion" && Schema.is(SuggestionId)(id)
        ? yield* executor.select({ id: suggestions.id }).from(suggestions).where(
          and(eq(suggestions.userId, user), eq(suggestions.id, id as `suggestion_${string}`))
        )
        : item.type === "post" && Schema.is(XPostId)(id)
        ? yield* executor.select({ id: posts.xPostId }).from(posts).where(
          and(eq(posts.userId, user), eq(posts.xPostId, id))
        )
        : item.type === "event" && Schema.is(SuggestionEventId)(id)
        ? yield* executor.select({ id: suggestionEvents.id }).from(suggestionEvents).where(
          and(eq(suggestionEvents.userId, user), eq(suggestionEvents.id, id as `sevent_${string}`))
        )
        : item.type === "event" && Schema.is(MemoryEventId)(id)
        ? yield* executor.select({ id: memoryEvents.id }).from(memoryEvents).where(
          and(eq(memoryEvents.userId, user), eq(memoryEvents.id, id as `mevent_${string}`))
        )
        : []
      if (found.length === 0) return yield* new NotFound({ resource: "evidence", id })
    }
  },
  Effect.catchTag("EffectDrizzleQueryError", Effect.die)
)
