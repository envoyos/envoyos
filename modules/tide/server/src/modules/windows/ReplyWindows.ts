import type { NotFound } from "@envoyos/tide-domain/Errors"
import { LiveEvent } from "@envoyos/tide-domain/events/LiveEvent"
import type { AccountId, SuggestionId, UserId, XPostId } from "@envoyos/tide-domain/Ids"
import { reciprocityLine } from "@envoyos/tide-domain/people/PeopleStats"
import { boundsOf, dayOf } from "@envoyos/tide-domain/plan/Plan"
import { isQuiet } from "@envoyos/tide-domain/settings/Settings"
import { OpenStatus } from "@envoyos/tide-domain/suggestions/Lifecycle"
import { OpenWindow, WINDOW_TARGET_AGE, type WindowDecision, windowGate } from "@envoyos/tide-domain/windows/Window"
import {
  WindowDraft,
  windowDraftPrompt,
  type WindowSubject,
  WindowTriage,
  windowTriagePrompt
} from "@envoyos/tide-domain/windows/WindowJobs"
import { and, asc, count, eq, gte, inArray, isNotNull, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Result from "effect/Result"
import { Database } from "../../platform/db/Database.ts"
import { Models } from "../../platform/models/Models.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { actions } from "../activity/tables.ts"
import { ModelJobs } from "../ai/ModelJobs.ts"
import { LiveEvents } from "../events/LiveEvents.ts"
import { MemoryReads } from "../memory/MemoryReads.ts"
import { Notifications } from "../notifications/Notifications.ts"
import { PeopleStats } from "../people/PeopleStats.ts"
import { PostCards } from "../posts/PostCards.ts"
import { posts } from "../posts/tables.ts"
import { UserSettings } from "../settings/UserSettings.ts"
import { Suggestions } from "../suggestions/Suggestions.ts"
import { suggestions } from "../suggestions/tables.ts"
import { replyWindows } from "./tables.ts"
import { windowPing } from "./WindowPing.ts"

/** A window's suggestion stays open this long after the post. */
const SUGGESTION_LIFE = Duration.hours(24)

/**
 * Reply windows, judged one at a time by `OpenReplyWindow`, in an order that spends nothing on a ping that can't go:
 * the gate (circle, reply rule, age, answered, pings on), quiet hours and a pause, the day's pings against
 * `pings.perDay`, then Haiku's triage and Sonnet's two angles (each checked against the budget by its tier), a `now`
 * reply suggestion, and the ping. Each stop records its decision and why on the window's row.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class ReplyWindows extends Context.Service<ReplyWindows, {
  /** One window, run by the workflow: gate, quiet, cap, triage, draft, ping. */
  readonly open: (userId: UserId, accountId: AccountId, postId: XPostId) => Effect.Effect<WindowDecision | null>
  /** Open windows (pinged, suggestion still open), the soonest to close first; one account's, or every account's. */
  readonly list: (
    userId: UserId,
    query: { readonly account?: AccountId | undefined }
  ) => Effect.Effect<ReadonlyArray<OpenWindow>, NotFound>
}>()("@envoyos/tide-server/ReplyWindows") {
  static readonly layer = Layer.effect(
    ReplyWindows,
    Effect.gen(function*() {
      const db = yield* Database
      const accounts = yield* Accounts
      const memory = yield* MemoryReads
      const cards = yield* PostCards
      const stats = yield* PeopleStats
      const settings = yield* UserSettings
      const jobs = yield* ModelJobs
      const models = yield* Models
      const suggestionsService = yield* Suggestions
      const notifications = yield* Notifications
      const live = yield* LiveEvents

      const rowKey = (userId: UserId, accountId: AccountId, postId: string) =>
        and(
          eq(replyWindows.userId, userId as `user_${string}`),
          eq(replyWindows.accountId, accountId as `account_${string}`),
          eq(replyWindows.postId, postId)
        )
      const decide = (
        userId: UserId,
        accountId: AccountId,
        postId: string,
        decision: WindowDecision,
        reason: string | null,
        extra: { readonly suggestionId?: SuggestionId; readonly pingedAt?: DateTime.Utc } = {}
      ) =>
        db.update(replyWindows).set({
          decision,
          reason,
          suggestionId: (extra.suggestionId ?? null) as `suggestion_${string}` | null,
          pingedAt: extra.pingedAt ?? null
        }).where(rowKey(userId, accountId, postId)).pipe(Effect.as(decision), Effect.orDie)

      // Whether the account already replied to the post: its reply captured, or its own reply request seen.
      const answered = Effect.fnUntraced(function*(userId: UserId, accountId: AccountId, me: string, postId: string) {
        const owner = userId as `user_${string}`
        const [reply] = yield* db.select({ n: count() }).from(posts).where(and(
          eq(posts.userId, owner),
          eq(posts.authorXUserId, me),
          sql`${posts.post}->'replyTo'->>'postId' = ${postId}`
        )).pipe(Effect.orDie)
        const [request] = yield* db.select({ n: count() }).from(actions).where(and(
          eq(actions.userId, owner),
          eq(actions.accountId, accountId as `account_${string}`),
          eq(actions.kind, "reply"),
          eq(actions.xPostId, postId)
        )).pipe(Effect.orDie)
        return (reply?.n ?? 0) + (request?.n ?? 0) > 0
      })

      const open = Effect.fn("ReplyWindows.open")(function*(userId: UserId, accountId: AccountId, postId: XPostId) {
        const [row] = yield* db.select().from(replyWindows).where(rowKey(userId, accountId, postId)).pipe(Effect.orDie)
        // Judged once: a workflow run again after a restart finds its decision.
        if (row === undefined || row.decision !== null) return row?.decision ?? null
        const account = yield* accounts.get(userId, accountId).pipe(Effect.orDie)
        const card = (yield* cards.cards(userId, [postId])).get(postId)
        if (card === undefined || card.author === null || account.xUserId === null) {
          return yield* decide(userId, accountId, postId, "skip", "postGone")
        }
        const user = yield* settings.get(userId)
        const standing = (yield* memory.standings(userId, [card.author.id], accountId)).get(card.author.id)

        // 1. The gate, with no model.
        const gate = windowGate({
          postAgeMs: row.seenAt.epochMilliseconds - card.post.createdAt.epochMilliseconds,
          isReply: card.post.replyTo !== null,
          circle: standing?.circle ?? null,
          reply: standing?.reply ?? null,
          alreadyAnswered: yield* answered(userId, accountId, account.xUserId, postId),
          pingsOn: user.notifications.pings.on
        })
        if (gate !== null) return yield* decide(userId, accountId, postId, "skip", gate)

        // 2. Quiet hours or a pause: nothing could reach the owner while the post is fresh.
        const now = yield* DateTime.now
        const paused = user.notifications.pausedUntil !== null &&
          DateTime.isGreaterThan(user.notifications.pausedUntil, now)
        if (isQuiet(user, now) || paused) {
          return yield* decide(userId, accountId, postId, "quiet", paused ? "paused" : "quietHours")
        }

        // 3. The day's pings, on the user's clock.
        const { start } = boundsOf(dayOf(now.epochMilliseconds, user.timeZone), user.timeZone)
        const [today] = yield* db.select({ n: count() }).from(replyWindows).where(and(
          eq(replyWindows.userId, userId as `user_${string}`),
          isNotNull(replyWindows.pingedAt),
          gte(replyWindows.pingedAt, DateTime.makeUnsafe(start))
        )).pipe(Effect.orDie)
        if ((today?.n ?? 0) >= user.notifications.pings.perDay) {
          return yield* decide(userId, accountId, postId, "over_cap", "pingsCap")
        }

        // 4 to 6. Triage on Haiku, then two angles on Sonnet, each within the budget.
        const brief = yield* memory.brief(userId, accountId)
        const person = (yield* stats.of(userId, card.author.id)).find((each) => each.accountId === accountId)
        const subject: WindowSubject = {
          postId,
          account: account.handle,
          brief: [
            ...(brief.focus === null ? [] : [`Focus: ${brief.focus}`]),
            ...(brief.voice === null ? [] : [`Voice: ${brief.voice}`]),
            ...(brief.pillars.length === 0 ? [] : [`Pillars: ${brief.pillars.join(", ")}`])
          ],
          person: { handle: card.author.handle, name: card.author.name, bio: card.author.bio },
          circle: standing!.circle!,
          reply: standing?.reply === "never" ? null : standing?.reply ?? null,
          reciprocity: reciprocityLine(person ?? { yourReplies30d: 0, theirReplies30d: 0 }),
          text: card.post.text
        }
        const drafted = yield* Effect.gen(function*() {
          const triage = yield* jobs.generate(userId, "windowTriage", {
            schema: WindowTriage,
            prompt: windowTriagePrompt(subject)
          })
          if (triage._tag === "Skipped") return { stop: "over_cap", reason: "budget" } as const
          if (!triage.value.worth) return { stop: "skip", reason: triage.value.why } as const
          const draft = yield* jobs.generate(userId, "windowDraft", {
            schema: WindowDraft,
            prompt: windowDraftPrompt(subject),
            effort: "low"
          })
          if (draft._tag === "Skipped") return { stop: "over_cap", reason: "budget" } as const
          return { angles: draft.value.angles } as const
        }).pipe(Effect.catchTags({
          ModelsOff: () => Effect.succeed({ stop: "skip", reason: "modelsOff" } as const),
          AiError: (error) =>
            Effect.as(
              Effect.logWarning("A reply window's model failed", { userId, postId }, error),
              { stop: "skip", reason: "modelFailed" } as const
            )
        }))
        if ("stop" in drafted) return yield* decide(userId, accountId, postId, drafted.stop, drafted.reason ?? null)

        // 7. The suggestion: a `now` reply; one already open for the post is linked, and nothing is pinged.
        const [first, second] = drafted.angles
        const created = yield* suggestionsService.create(
          userId,
          { kind: "model", job: "windowDraft", model: models.draftModel },
          {
            account: accountId,
            kind: "reply",
            draft: { kind: "reply", angle: first!.angle.trim(), text: first!.text.trim() },
            why: `${first!.why.trim()}\n\nAnother angle: ${second!.angle.trim()}`,
            priority: "now",
            targetPostId: postId,
            expiresAt: DateTime.addDuration(card.post.createdAt, SUGGESTION_LIFE)
          },
          { dryRun: false }
        ).pipe(Effect.result)
        if (Result.isFailure(created)) {
          const error = created.failure
          return error._tag === "Conflict" && error.existingId !== undefined
            ? yield* decide(userId, accountId, postId, "skip", "openSuggestion", {
              suggestionId: error.existingId as SuggestionId
            })
            : yield* decide(userId, accountId, postId, "skip", error._tag)
        }
        const suggestion = created.success.suggestion

        // 8. The ping. Held by a switch or a cap: no ping, the suggestion stays on Home.
        const closesAt = DateTime.addDuration(card.post.createdAt, WINDOW_TARGET_AGE)
        const outcome = yield* notifications.send(
          userId,
          windowPing({ account, author: card.author, post: card.post, suggestion, closesAt, now })
        ).pipe(Effect.catchTag("Unavailable", () => Effect.succeed({ _tag: "Unavailable" } as const)))
        const decision = yield* outcome._tag === "Held"
          ? decide(userId, accountId, postId, outcome.reason === "quiet" ? "quiet" : "over_cap", outcome.reason, {
            suggestionId: suggestion.id
          })
          : decide(userId, accountId, postId, "ping", outcome._tag === "Sent" ? null : outcome._tag, {
            suggestionId: suggestion.id,
            pingedAt: now
          })
        yield* live.publish(
          userId,
          LiveEvent.cases.WindowOpened.make({ accountId, postId, suggestionId: suggestion.id })
        )
        return decision
      })

      const list = Effect.fn("ReplyWindows.list")(function*(
        userId: UserId,
        query: { readonly account?: AccountId | undefined }
      ) {
        if (query.account !== undefined) yield* accounts.get(userId, query.account)
        const rows = yield* db.select({
          accountId: replyWindows.accountId,
          postId: replyWindows.postId,
          seenAt: replyWindows.seenAt,
          pingedAt: replyWindows.pingedAt,
          suggestionId: replyWindows.suggestionId,
          expiresAt: suggestions.expiresAt
        }).from(replyWindows).innerJoin(
          suggestions,
          and(eq(suggestions.userId, replyWindows.userId), eq(suggestions.id, replyWindows.suggestionId))
        ).where(and(
          eq(replyWindows.userId, userId as `user_${string}`),
          query.account === undefined ? undefined : eq(replyWindows.accountId, query.account as `account_${string}`),
          eq(replyWindows.decision, "ping"),
          inArray(suggestions.status, [...OpenStatus.literals])
        )).orderBy(asc(replyWindows.seenAt)).pipe(Effect.orDie)
        const found = yield* cards.cards(userId, rows.map((row) => row.postId))

        return rows.flatMap((row) => {
          const card = found.get(row.postId)
          if (card === undefined || row.pingedAt === null || row.suggestionId === null) return []
          return [
            new OpenWindow({
              accountId: row.accountId as AccountId,
              post: card,
              suggestionId: row.suggestionId as SuggestionId,
              seenAt: row.seenAt,
              pingedAt: row.pingedAt,
              closesAt: DateTime.addDuration(card.post.createdAt, WINDOW_TARGET_AGE),
              expiresAt: row.expiresAt
            })
          ]
        }).sort((a, b) => a.closesAt.epochMilliseconds - b.closesAt.epochMilliseconds)
      })

      return ReplyWindows.of({ open, list })
    })
  )
}
