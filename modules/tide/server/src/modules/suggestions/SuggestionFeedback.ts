import type { InvalidRequest, NotFound } from "@envoyos/tide-domain/Errors"
import type { AccountId, UserId } from "@envoyos/tide-domain/Ids"
import { feedbackOf, type SuggestionFeedback as Feedback } from "@envoyos/tide-domain/suggestions/Feedback"
import { and, asc, eq, gte } from "drizzle-orm"
import * as Context from "effect/Context"
import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../../platform/db/Database.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { toEvent, toSuggestion } from "./SuggestionRows.ts"
import { suggestionEvents, suggestions } from "./tables.ts"

/**
 * What the owner's answers to the agents' suggestions said since a time, for one account or all of them: read from
 * the events (with their suggestions as they stand) and grouped by `feedbackOf`.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class SuggestionFeedback extends Context.Service<SuggestionFeedback, {
  readonly feedback: (
    userId: UserId,
    query: { readonly since: DateTime.Utc; readonly account?: AccountId | undefined }
  ) => Effect.Effect<Feedback, NotFound | InvalidRequest>
}>()("@envoyos/tide-server/SuggestionFeedback") {
  static readonly layer = Layer.effect(
    SuggestionFeedback,
    Effect.gen(function*() {
      const db = yield* Database
      const accounts = yield* Accounts

      const feedback = Effect.fn("SuggestionFeedback.feedback")(function*(
        userId: UserId,
        query: { readonly since: DateTime.Utc; readonly account?: AccountId | undefined }
      ) {
        if (query.account !== undefined) yield* accounts.get(userId, query.account)
        const owner = userId as `user_${string}`
        const rows = yield* db.select().from(suggestionEvents).innerJoin(
          suggestions,
          and(eq(suggestions.userId, suggestionEvents.userId), eq(suggestions.id, suggestionEvents.suggestionId))
        ).where(and(
          eq(suggestionEvents.userId, owner),
          gte(suggestionEvents.at, query.since),
          query.account === undefined ? undefined : eq(suggestions.accountId, query.account as `account_${string}`)
        )).orderBy(asc(suggestionEvents.at)).pipe(Effect.orDie)

        return feedbackOf(
          query.since,
          rows.map((row) => ({ event: toEvent(row.suggestion_events), suggestion: toSuggestion(row.suggestions) }))
        )
      })

      return SuggestionFeedback.of({ feedback })
    })
  )
}
