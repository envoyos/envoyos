import type { SuggestionId, UserId } from "@envoyos/tide-domain/Ids"
import { textOf } from "@envoyos/tide-domain/suggestions/Draft"
import type { SuggestionKind } from "@envoyos/tide-domain/suggestions/Kinds"
import { effectiveDraft } from "@envoyos/tide-domain/suggestions/Lifecycle"
import type { Tags } from "@envoyos/tide-domain/tags/Tags"
import { and, asc, eq, inArray, isNull } from "drizzle-orm"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../../platform/db/Database.ts"
import { suggestions } from "./tables.ts"

/**
 * An open suggestion the tagger hasn't read: its kind and the text it would post.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Untagged {
  readonly id: SuggestionId
  readonly kind: SuggestionKind
  readonly text: string
}

/**
 * Suggestions' tags: the open ones without any, oldest first, and the tagger's reading kept on each. Tags describe the
 * draft and change nothing in its life, so they are written beside it, with no event.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class SuggestionTags extends Context.Service<SuggestionTags, {
  readonly untagged: (userId: UserId, limit: number) => Effect.Effect<ReadonlyArray<Untagged>>
  readonly tag: (userId: UserId, id: SuggestionId, tags: Tags) => Effect.Effect<void>
}>()("@envoyos/tide-server/SuggestionTags") {
  static readonly layer = Layer.effect(
    SuggestionTags,
    Effect.gen(function*() {
      const db = yield* Database

      const untagged = Effect.fn("SuggestionTags.untagged")(function*(userId: UserId, limit: number) {
        const rows = yield* db.select({
          id: suggestions.id,
          kind: suggestions.kind,
          draft: suggestions.draft,
          yourDraft: suggestions.yourDraft
        }).from(suggestions).where(and(
          eq(suggestions.userId, userId as `user_${string}`),
          inArray(suggestions.status, ["proposed", "kept", "scheduled"]),
          isNull(suggestions.tags)
        )).orderBy(asc(suggestions.createdAt)).limit(limit).pipe(Effect.orDie)
        return rows.map((row) => ({ id: row.id as SuggestionId, kind: row.kind, text: textOf(effectiveDraft(row)) }))
      })

      const tag = Effect.fn("SuggestionTags.tag")(function*(userId: UserId, id: SuggestionId, tags: Tags) {
        yield* db.update(suggestions).set({ tags }).where(and(
          eq(suggestions.userId, userId as `user_${string}`),
          eq(suggestions.id, id as `suggestion_${string}`)
        )).pipe(Effect.orDie)
      })

      return SuggestionTags.of({ untagged, tag })
    })
  )
}
