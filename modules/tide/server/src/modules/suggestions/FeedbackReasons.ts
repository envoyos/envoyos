import type { AccountId, MemoryId, UserId } from "@envoyos/tide-domain/Ids"
import { type Draft, textOf } from "@envoyos/tide-domain/suggestions/Draft"
import { type Derived, EditChange, LESSON_TEXT } from "@envoyos/tide-domain/suggestions/EditChange"
import type { SuggestionEventData } from "@envoyos/tide-domain/suggestions/Events"
import { SkipReason } from "@envoyos/tide-domain/suggestions/Lifecycle"
import { and, eq, gte, inArray, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schema from "effect/Schema"
import { Database } from "../../platform/db/Database.ts"
import { Models } from "../../platform/models/Models.ts"
import { ModelJobs } from "../ai/ModelJobs.ts"
import { Memory } from "../memory/Memory.ts"
import { suggestionEvents, suggestions } from "./tables.ts"

/** How far back a skip or an edit waits to be explained, and how many one sweep explains. */
const PENDING = Duration.hours(24)
const PER_SWEEP = 50
/** A code seen this often for an account in `WINDOW` proposes (or reinforces) its lesson. */
const LESSON_AT = 3
const WINDOW = Duration.days(14)

const Reasons = Schema.Struct({
  reasons: Schema.Array(SkipReason).check(Schema.isMaxLength(3)).annotate({
    description: "The most likely reasons, most likely first; none when nothing is clear."
  })
})
const Changes = Schema.Struct({
  changes: Schema.Array(EditChange).check(Schema.isMaxLength(5)).annotate({
    description: "What the owner's version changed from the draft."
  })
})

type Pending = {
  readonly userId: string
  readonly id: string
  readonly accountId: string
  readonly kind: string
  readonly data: SuggestionEventData
  readonly at: DateTime.Utc
}

/**
 * Reads the owner's silent feedback on Haiku (`feedbackReasons`): a skip without reasons or a note gets its likely
 * reasons, an edit what it changed, kept on the event as `derived`. Then the server counts: a code seen for an account
 * `LESSON_AT` times in 14 days proposes a lesson in fixed words (`LESSON_TEXT`), or reinforces the one it proposed.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class FeedbackReasons extends Context.Service<FeedbackReasons, {
  /** Explains the user's recent skips and edits not explained yet; how many it explained. */
  readonly explain: (userId: UserId) => Effect.Effect<number>
  /** `explain` for every user with any waiting. */
  readonly sweep: Effect.Effect<number>
}>()("@envoyos/tide-server/FeedbackReasons") {
  static readonly layer = Layer.effect(
    FeedbackReasons,
    Effect.gen(function*() {
      const db = yield* Database
      const jobs = yield* ModelJobs
      const memory = yield* Memory
      const models = yield* Models
      const by = { kind: "model", job: "feedbackReasons", model: models.smallModel } as const

      const codesOf = (data: SuggestionEventData): ReadonlyArray<SkipReason | EditChange> =>
        data.kind === "skipped" || data.kind === "edited"
          ? [...data.derived?.reasons ?? [], ...data.derived?.changes ?? []]
          : []

      // The lesson a code proposes for an account, once: found again by the stable key in its evidence.
      const learn = Effect.fnUntraced(function*(event: Pending, code: SkipReason | EditChange) {
        const text = LESSON_TEXT[code]
        if (text === null) return
        const userId = event.userId as UserId
        const since = DateTime.subtractDuration(yield* DateTime.now, WINDOW)
        const recent = yield* db.select({ data: suggestionEvents.data }).from(suggestionEvents)
          .innerJoin(
            suggestions,
            and(eq(suggestions.userId, suggestionEvents.userId), eq(suggestions.id, suggestionEvents.suggestionId))
          )
          .where(and(
            eq(suggestionEvents.userId, event.userId as `user_${string}`),
            eq(suggestions.accountId, event.accountId as `account_${string}`),
            inArray(suggestionEvents.kind, ["skipped", "edited"]),
            gte(suggestionEvents.at, since)
          )).pipe(Effect.orDie)
        const seen = recent.filter((row) => codesOf(row.data).includes(code)).length
        if (seen < LESSON_AT) return

        const key = `feedback:${event.accountId}:${code}`
        const evidence = [{ type: "event" as const, id: event.id }]
        const proposed = yield* memory.list(userId, {
          account: event.accountId as AccountId,
          kind: "lesson",
          statuses: ["proposed", "active"],
          pageSize: 100
        }).pipe(Effect.orDie)
        const existing = proposed.items.find((entry) =>
          entry.evidence.some((each) => each.type === "stat" && each.id === key)
        )
        if (existing !== undefined) {
          yield* memory.reinforce(userId, by, existing.id as MemoryId, evidence).pipe(Effect.ignore)
          return
        }
        yield* memory.write(userId, by, {
          scope: "account",
          account: event.accountId as AccountId,
          kind: "lesson",
          text,
          source: event.kind === "skipped" ? "skip" : "edit",
          evidence: [{ type: "stat", id: key }, ...evidence]
        }).pipe(Effect.ignore)
      })

      const explain = Effect.fnUntraced(function*(event: Pending, draft: Draft) {
        const userId = event.userId as UserId
        const derived = event.data.kind === "edited" ?
          yield* jobs.generate(userId, "feedbackReasons", {
            schema: Changes,
            prompt: [
              {
                role: "system",
                content: "The owner of an X account rewrote a draft before posting. Say what changed."
              },
              {
                role: "user",
                content: `<subject id="${event.id}">\nBefore:\n${textOf(event.data.before)}\n\nAfter:\n${
                  textOf(event.data.after)
                }\n</subject>`
              }
            ]
          }).pipe(Effect.map((outcome) => outcome._tag === "Answered" ? { changes: outcome.value.changes } : null)) :
          yield* jobs.generate(userId, "feedbackReasons", {
            schema: Reasons,
            prompt: [
              {
                role: "system",
                content:
                  "The owner of an X account skipped a suggested draft without saying why. Give its likely reasons."
              },
              { role: "user", content: `<subject id="${event.id}">\n${textOf(draft)}\n</subject>` }
            ]
          }).pipe(Effect.map((outcome) => outcome._tag === "Answered" ? { reasons: outcome.value.reasons } : null))
        if (derived === null) return false

        const kept: Derived = { by, ...derived }
        if (event.data.kind !== "skipped" && event.data.kind !== "edited") return false
        yield* db.update(suggestionEvents).set({ data: { ...event.data, derived: kept } }).where(and(
          eq(suggestionEvents.userId, event.userId as `user_${string}`),
          eq(suggestionEvents.id, event.id as `sevent_${string}`)
        )).pipe(Effect.orDie)
        for (const code of new Set([...kept.reasons ?? [], ...kept.changes ?? []])) {
          yield* learn({ ...event, data: { ...event.data, derived: kept } }, code)
        }
        return true
      })

      const pendingSince = Effect.map(DateTime.now, (now) => DateTime.subtractDuration(now, PENDING))
      const waiting = (since: DateTime.Utc) =>
        and(
          gte(suggestionEvents.at, since),
          sql`${suggestionEvents.by}->>'kind' = 'owner'`,
          sql`${suggestionEvents.data}->'derived' is null`,
          sql`(${suggestionEvents.kind} = 'edited' or (${suggestionEvents.kind} = 'skipped' and jsonb_array_length(${suggestionEvents.data}->'reasons') = 0 and ${suggestionEvents.data}->>'note' is null))`
        )

      const explainAll = Effect.fn("FeedbackReasons.explain")(function*(userId: UserId) {
        const pending = yield* db.select({
          userId: suggestionEvents.userId,
          id: suggestionEvents.id,
          accountId: suggestions.accountId,
          kind: suggestionEvents.kind,
          data: suggestionEvents.data,
          at: suggestionEvents.at,
          draft: suggestions.draft
        }).from(suggestionEvents)
          .innerJoin(
            suggestions,
            and(eq(suggestions.userId, suggestionEvents.userId), eq(suggestions.id, suggestionEvents.suggestionId))
          )
          .where(and(eq(suggestionEvents.userId, userId as `user_${string}`), waiting(yield* pendingSince)))
          .orderBy(suggestionEvents.at).limit(PER_SWEEP).pipe(Effect.orDie)

        let explained = 0
        for (const event of pending) {
          // A model error or the cap never stops the rest; what was deferred waits for the next sweep.
          const done = yield* explain(event, event.draft).pipe(
            Effect.catchCause((cause) => Effect.as(Effect.logWarning("Explaining feedback failed", cause), false))
          )
          if (done) explained++
        }
        return explained
      })

      const sweep = Effect.gen(function*() {
        const users = yield* db.selectDistinct({ userId: suggestionEvents.userId }).from(suggestionEvents)
          .where(waiting(yield* pendingSince)).pipe(Effect.orDie)
        let explained = 0
        for (const { userId } of users) explained += yield* explainAll(userId as UserId)
        return explained
      }).pipe(Effect.withSpan("FeedbackReasons.sweep"))

      return FeedbackReasons.of({ explain: explainAll, sweep })
    })
  )
}
