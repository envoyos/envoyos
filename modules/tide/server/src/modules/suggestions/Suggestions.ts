import { Created, Scheduled, SuggestionDetail } from "@envoyos/tide-domain/api/SuggestionsApi"
import { Conflict, InvalidRequest, NotFound } from "@envoyos/tide-domain/Errors"
import { LiveEvent } from "@envoyos/tide-domain/events/LiveEvent"
import type {
  AccountId,
  ConversationId,
  CycleId,
  ExperimentId,
  SuggestionId,
  UserId,
  XUserId
} from "@envoyos/tide-domain/Ids"
import type { Origin } from "@envoyos/tide-domain/Origin"
import { scheduleWarnings } from "@envoyos/tide-domain/plan/Timing"
import { type Draft, sameDraft } from "@envoyos/tide-domain/suggestions/Draft"
import type { DraftPatch } from "@envoyos/tide-domain/suggestions/Events"
import { answersPost, expiryOf, isOriginal, type SuggestionKind } from "@envoyos/tide-domain/suggestions/Kinds"
import {
  effectiveDraft,
  expiryWhenScheduled,
  isOpen,
  OpenStatus,
  type Priority,
  restorable,
  type SkipReason,
  type SuggestionStatus
} from "@envoyos/tide-domain/suggestions/Lifecycle"
import type { Suggestion, SuggestionChanges, SuggestionInput } from "@envoyos/tide-domain/suggestions/Suggestion"
import { and, asc, desc, eq, gte, inArray, lt, lte, ne, sql } from "drizzle-orm"
import { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as SqlError from "effect/sql/SqlError"
import * as WorkflowEngine from "effect/workflow/WorkflowEngine"
import { fromString, toUUID, typeid } from "typeid-js"
import { Database, type Transaction } from "../../platform/db/Database.ts"
import { before, cursorOf, DEFAULT_PAGE_SIZE, type Page, pageOf } from "../../platform/db/Keyset.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { LiveEvents } from "../events/LiveEvents.ts"
import { ExperimentArms } from "../experiments/ExperimentArms.ts"
import { reminders } from "../plan/tables.ts"
import { posts } from "../posts/tables.ts"
import { DeliverReminder } from "../reminders/DeliverReminder.ts"
import { UserSettings } from "../settings/UserSettings.ts"
import { Related } from "./Related.ts"
import { cancelReminders, owned, record, SuggestionMoves } from "./SuggestionMoves.ts"
import { type Row, toEvent, toSuggestion } from "./SuggestionRows.ts"
import { suggestionEvents, suggestions } from "./tables.ts"

const EXPIRY: Origin = { kind: "server", reason: "expiry" }

// Two creates for one open target at once: the partial unique index refuses the second. Drizzle wraps the client's
// failure in a `Cause`.
const isOpenTargetTaken = (error: unknown) => {
  if (!(error instanceof EffectDrizzleQueryError) || !Cause.isCause(error.cause)) return false
  const failure = Cause.squash(error.cause)
  return SqlError.isSqlError(failure) && failure.reason._tag === "UniqueViolation" &&
    failure.reason.constraint === "suggestions_user_account_open_target_idx"
}

/**
 * What `list` filters by; everything when left out.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface SuggestionQuery {
  readonly account?: AccountId | undefined
  readonly statuses?: ReadonlyArray<SuggestionStatus> | undefined
  readonly kinds?: ReadonlyArray<SuggestionKind> | undefined
  readonly priorities?: ReadonlyArray<Priority> | undefined
  readonly ids?: ReadonlyArray<SuggestionId> | undefined
  /** Made in this cycle. */
  readonly cycle?: CycleId | undefined
  /** Written for this experiment. */
  readonly experiment?: ExperimentId | undefined
  /** Answering one of these posts. */
  readonly targets?: ReadonlyArray<string> | undefined
  /** Changed at or after this time. */
  readonly changedSince?: DateTime.Utc | undefined
  readonly pageSize?: number | undefined
  readonly pageToken?: string | undefined
}

/**
 * Suggestions and their life. `create` refuses only on facts (an account or target that isn't the user's, a time
 * already past, a reply or quote already open for the same account and post) and answers with related facts. Every
 * move is checked against the lifecycle (`Conflict { statusNotAllowed }` otherwise) and kept as an event. The author
 * revises (`update`) only while proposed and the owner hasn't edited it; the owner's version (`edit`) sits beside the
 * author's draft, and the author's draft again clears it.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Suggestions extends Context.Service<Suggestions, {
  readonly create: (
    userId: UserId,
    by: Origin,
    input: SuggestionInput,
    /** `conversationId`: the Ask conversation it comes from (an `ask` origin names its own). */
    options: { readonly dryRun: boolean; readonly conversationId?: ConversationId | undefined }
  ) => Effect.Effect<Created, NotFound | Conflict | InvalidRequest>
  readonly list: (userId: UserId, query: SuggestionQuery) => Effect.Effect<Page<Suggestion>, NotFound | InvalidRequest>
  readonly get: (userId: UserId, id: SuggestionId) => Effect.Effect<SuggestionDetail, NotFound>
  /** The author's revision: only while proposed and while the owner hasn't edited it. */
  readonly update: (
    userId: UserId,
    by: Origin,
    id: SuggestionId,
    changes: SuggestionChanges
  ) => Effect.Effect<Suggestion, NotFound | Conflict | InvalidRequest>
  /** The owner's version, kept beside the author's draft; the author's draft again clears it. */
  readonly edit: (
    userId: UserId,
    by: Origin,
    id: SuggestionId,
    draft: Draft
  ) => Effect.Effect<Suggestion, NotFound | Conflict | InvalidRequest>
  readonly keep: (userId: UserId, by: Origin, id: SuggestionId) => Effect.Effect<Suggestion, NotFound | Conflict>
  readonly schedule: (
    userId: UserId,
    by: Origin,
    id: SuggestionId,
    at: DateTime.Utc
  ) => Effect.Effect<Scheduled, NotFound | Conflict>
  readonly unschedule: (userId: UserId, by: Origin, id: SuggestionId) => Effect.Effect<Suggestion, NotFound | Conflict>
  readonly skip: (
    userId: UserId,
    by: Origin,
    id: SuggestionId,
    reasons: ReadonlyArray<SkipReason>,
    note: string | undefined
  ) => Effect.Effect<Suggestion, NotFound | Conflict>
  /** Undoes a skip, within `RESTORE_WINDOW` (`Conflict { restoreWindowPassed }` after). */
  readonly restore: (userId: UserId, by: Origin, id: SuggestionId) => Effect.Effect<Suggestion, NotFound | Conflict>
  /** The owner's note for the agent, on a suggestion in any status; `null` clears it. */
  readonly note: (
    userId: UserId,
    by: Origin,
    id: SuggestionId,
    text: string | null
  ) => Effect.Effect<Suggestion, NotFound>
  /** Its author takes back a proposal, with why; the owner skips instead (`Conflict { statusNotAllowed }`). */
  readonly withdraw: (
    userId: UserId,
    by: Origin,
    id: SuggestionId,
    why: string
  ) => Effect.Effect<Suggestion, NotFound | Conflict>
  /** Expires every open suggestion past its time, for every user: the expiry cron. Returns how many. */
  readonly expire: Effect.Effect<number>
}>()("@envoyos/tide-server/Suggestions") {
  static readonly layer = Layer.effect(
    Suggestions,
    Effect.gen(function*() {
      const db = yield* Database
      const accounts = yield* Accounts
      const settings = yield* UserSettings
      const engine = yield* WorkflowEngine.WorkflowEngine
      const live = yield* LiveEvents
      const related = yield* Related
      const arms = yield* ExperimentArms
      const { move } = yield* SuggestionMoves

      const openTarget = Effect.fnUntraced(function*(userId: UserId, accountId: AccountId, targetPostId: string) {
        const [open] = yield* db.select({ id: suggestions.id }).from(suggestions).where(and(
          eq(suggestions.userId, userId as `user_${string}`),
          eq(suggestions.accountId, accountId as `account_${string}`),
          eq(suggestions.targetPostId, targetPostId),
          inArray(suggestions.status, [...OpenStatus.literals]),
          inArray(suggestions.kind, ["reply", "mentionReply", "quote"])
        )).pipe(Effect.orDie)
        return open === undefined ? undefined : new Conflict({ reason: "openTarget", existingId: open.id })
      })

      const create = Effect.fn("Suggestions.create")(function*(
        userId: UserId,
        by: Origin,
        input: SuggestionInput,
        options: { readonly dryRun: boolean; readonly conversationId?: ConversationId | undefined }
      ) {
        yield* accounts.get(userId, input.account)
        const now = yield* DateTime.now
        const targetPostId = input.targetPostId ?? null

        // A reply, mention reply or quote answers a post the user's captures hold.
        let target: { readonly author: string; readonly at: DateTime.Utc } | undefined
        if (answersPost(input.kind) && targetPostId !== null) {
          const [post] = yield* db.select({ author: posts.authorXUserId, at: posts.createdAt }).from(posts).where(
            and(eq(posts.userId, userId as `user_${string}`), eq(posts.xPostId, targetPostId))
          ).pipe(Effect.orDie)
          if (post === undefined) return yield* new NotFound({ resource: "post", id: targetPostId })
          target = post
        }

        const expiresAt = input.expiresAt ?? expiryOf(input.kind, now, target?.at ?? null)
        if (!DateTime.isGreaterThan(expiresAt, now)) {
          return yield* new InvalidRequest({ field: "expiresAt", problem: "outOfRange" })
        }
        if (target !== undefined) {
          const taken = yield* openTarget(userId, input.account, targetPostId!)
          if (taken !== undefined) return yield* taken
        }
        if (input.experiment !== undefined) yield* arms.check(userId, input.account, input.experiment)

        const facts = yield* related.of(userId, { draft: input.draft, targetPostId })
        const row: Row = {
          userId: userId as `user_${string}`,
          id: typeid("suggestion").toString() as `suggestion_${string}`,
          accountId: input.account as `account_${string}`,
          kind: input.kind,
          status: "proposed",
          draft: input.draft,
          yourDraft: null,
          why: input.why ?? null,
          priority: input.priority ?? "today",
          targetPostId,
          targetAuthorId: target?.author ?? null,
          suggestedAt: input.suggestedAt ?? null,
          scheduledAt: null,
          expiresAt,
          postedPostId: null,
          postedAt: null,
          match: null,
          outcome: null,
          origin: by,
          lastNote: null,
          cycleId: by.kind === "cycle" || by.kind === "model" ? (by.cycleId ?? null) as `cycle_${string}` | null : null,
          conversationId: (options.conversationId ?? (by.kind === "ask" ? by.conversationId : null)) as
            | `conversation_${string}`
            | null,
          tags: null,
          links: input.links === undefined || input.links.length === 0 ? null : input.links,
          experimentId: (input.experiment?.id ?? null) as `experiment_${string}` | null,
          arm: input.experiment?.arm ?? null,
          createdAt: now,
          updatedAt: now
        }
        if (options.dryRun) return new Created({ suggestion: toSuggestion(row), related: facts, saved: false })

        yield* db.transaction(Effect.fnUntraced(function*(tx) {
          yield* tx.insert(suggestions).values(row)
          yield* record(tx, userId, row.id, by, { kind: "created", draft: input.draft }, now)
        })).pipe(
          Effect.catch((error) =>
            isOpenTargetTaken(error)
              ? Effect.flatMap(
                openTarget(userId, input.account, targetPostId!),
                (taken) => taken === undefined ? Effect.die(error) : Effect.fail(taken)
              )
              : Effect.die(error)
          )
        )
        yield* live.publish(
          userId,
          LiveEvent.cases.SuggestionCreated.make({
            accountId: input.account,
            suggestionId: row.id as SuggestionId,
            status: "proposed"
          })
        )
        return new Created({ suggestion: toSuggestion(row), related: facts, saved: true })
      })

      const list = Effect.fn("Suggestions.list")(function*(userId: UserId, query: SuggestionQuery) {
        if (query.account !== undefined) yield* accounts.get(userId, query.account)
        const cursor = yield* cursorOf(query.pageToken)
        const size = query.pageSize ?? DEFAULT_PAGE_SIZE
        const key = sql<string>`${suggestions.id}::text`
        const among = <T extends string>(column: Parameters<typeof inArray>[0], values: ReadonlyArray<T> | undefined) =>
          values === undefined || values.length === 0 ? undefined : inArray(column, [...values])

        const rows = yield* db.select().from(suggestions).where(and(
          eq(suggestions.userId, userId as `user_${string}`),
          query.account === undefined ? undefined : eq(suggestions.accountId, query.account as `account_${string}`),
          among(suggestions.status, query.statuses),
          among(suggestions.kind, query.kinds),
          among(suggestions.priority, query.priorities),
          among(suggestions.id, query.ids),
          among(suggestions.targetPostId, query.targets),
          query.cycle === undefined ? undefined : eq(suggestions.cycleId, query.cycle as `cycle_${string}`),
          query.experiment === undefined
            ? undefined
            : eq(suggestions.experimentId, query.experiment as `experiment_${string}`),
          query.changedSince === undefined ? undefined : gte(suggestions.updatedAt, query.changedSince),
          before(suggestions.createdAt, key, cursor)
        )).orderBy(desc(suggestions.createdAt), desc(key)).limit(size + 1).pipe(Effect.orDie)
        return pageOf(
          rows,
          size,
          // The key is the id as Postgres orders it: its UUID's text.
          (row) => ({ at: row.createdAt.epochMilliseconds, key: toUUID(fromString(row.id, "suggestion")) }),
          (page) => page.map(toSuggestion)
        )
      })

      const eventsOf = (userId: UserId, id: string) =>
        db.select().from(suggestionEvents).where(and(
          eq(suggestionEvents.userId, userId as `user_${string}`),
          eq(suggestionEvents.suggestionId, id as `suggestion_${string}`)
        )).orderBy(asc(suggestionEvents.at), asc(suggestionEvents.id)).pipe(Effect.orDie)

      const get = Effect.fn("Suggestions.get")(function*(userId: UserId, id: SuggestionId) {
        const [row] = yield* db.select().from(suggestions).where(owned(userId, id)).pipe(Effect.orDie)
        if (row === undefined) return yield* new NotFound({ resource: "suggestion", id })
        return new SuggestionDetail({
          suggestion: toSuggestion(row),
          events: (yield* eventsOf(userId, id)).map(toEvent)
        })
      })

      const update = Effect.fn("Suggestions.update")(function*(
        userId: UserId,
        by: Origin,
        id: SuggestionId,
        changes: SuggestionChanges
      ) {
        // The owner's word on a draft is `edit`: an author revises its own proposal while it waits.
        if (by.kind === "owner") return yield* new Conflict({ reason: "statusNotAllowed" })
        return yield* move<Conflict | InvalidRequest>(userId, by, id, {
          to: (row) => row.status,
          allowed: (row) => row.status === "proposed",
          refuse: (row) =>
            row.yourDraft !== null
              ? new Conflict({ reason: "editedByOwner" })
              : changes.draft !== undefined && changes.draft.kind !== row.kind
              ? new InvalidRequest({ field: "draft", problem: "invalid" })
              : undefined,
          changes: () => ({ ...changes }),
          event: (before, after) => {
            const was: { -readonly [K in keyof DraftPatch]: DraftPatch[K] } = {}
            const is: { -readonly [K in keyof DraftPatch]: DraftPatch[K] } = {}
            if (!sameDraft(before.draft, after.draft)) [was.draft, is.draft] = [before.draft, after.draft]
            if (before.why !== after.why) [was.why, is.why] = [before.why, after.why]
            if (before.priority !== after.priority) [was.priority, is.priority] = [before.priority, after.priority]
            if (!DateTime.Equivalence(before.expiresAt, after.expiresAt)) {
              ;[was.expiresAt, is.expiresAt] = [before.expiresAt, after.expiresAt]
            }
            if (before.suggestedAt?.epochMilliseconds !== after.suggestedAt?.epochMilliseconds) {
              ;[was.suggestedAt, is.suggestedAt] = [before.suggestedAt, after.suggestedAt]
            }
            return Object.keys(is).length === 0 ? undefined : { kind: "updated", before: was, after: is }
          }
        })
      })

      const edit = Effect.fn("Suggestions.edit")((userId: UserId, by: Origin, id: SuggestionId, draft: Draft) =>
        move<InvalidRequest>(userId, by, id, {
          to: (row) => row.status,
          allowed: (row) => isOpen(row.status),
          refuse: (row) =>
            draft.kind === row.kind ? undefined : new InvalidRequest({ field: "draft", problem: "invalid" }),
          changes: (row) => ({ yourDraft: sameDraft(draft, row.draft) ? null : draft }),
          event: (before, after) => {
            const [was, is] = [effectiveDraft(before), effectiveDraft(after)]
            return sameDraft(was, is) ? undefined : { kind: "edited", before: was, after: is }
          }
        })
      )

      const keep = Effect.fn("Suggestions.keep")((userId: UserId, by: Origin, id: SuggestionId) =>
        move(userId, by, id, { to: () => "kept", event: () => ({ kind: "kept" }) })
      )

      const schedule = Effect.fn("Suggestions.schedule")(
        function*(userId: UserId, by: Origin, id: SuggestionId, at: DateTime.Utc) {
          const reminderId = typeid("reminder").toString() as `reminder_${string}`
          const clock = yield* settings.get(userId)
          const suggestion = yield* move(userId, by, id, {
            to: () => "scheduled",
            changes: (row) => ({ scheduledAt: at, expiresAt: expiryWhenScheduled(row.expiresAt, at, clock.timeZone) }),
            event: () => ({ kind: "scheduled", at }),
            after: Effect.fnUntraced(function*(tx: Transaction, row: Row, now: DateTime.Utc) {
              yield* cancelReminders(tx, userId, id)
              yield* tx.insert(reminders).values({
                userId: userId as `user_${string}`,
                id: reminderId,
                suggestionId: id as `suggestion_${string}`,
                accountId: row.accountId,
                at,
                status: "pending",
                createdAt: now
              })
            })
          })

          yield* DeliverReminder.execute({ userId, reminderId }, { discard: true }).pipe(
            Effect.provideService(WorkflowEngine.WorkflowEngine, engine)
          )

          // The limits are advice: the account's other originals around then, scheduled or posted, against this one.
          const account = yield* accounts.get(userId, suggestion.accountId).pipe(Effect.orDie)
          const around = {
            from: DateTime.subtractDuration(at, Duration.days(1)),
            to: DateTime.addDuration(at, Duration.days(1))
          }
          const scheduled = yield* db.select({ at: suggestions.scheduledAt, kind: suggestions.kind }).from(suggestions)
            .where(and(
              eq(suggestions.userId, userId as `user_${string}`),
              eq(suggestions.accountId, suggestion.accountId as `account_${string}`),
              ne(suggestions.id, id as `suggestion_${string}`),
              eq(suggestions.status, "scheduled"),
              gte(suggestions.scheduledAt, around.from),
              lte(suggestions.scheduledAt, around.to)
            )).pipe(Effect.orDie)
          const posted = account.xUserId === null ?
            [] :
            yield* db.select({ at: posts.createdAt }).from(posts).where(and(
              eq(posts.userId, userId as `user_${string}`),
              eq(posts.authorXUserId, account.xUserId as XUserId),
              sql`${posts.post}->'replyTo' = 'null'::jsonb`,
              gte(posts.createdAt, around.from),
              lte(posts.createdAt, around.to)
            )).pipe(Effect.orDie)
          const times = [
            ...scheduled.flatMap((other) =>
              isOriginal(other.kind) && other.at !== null ? [other.at.epochMilliseconds] : []
            ),
            ...posted.map((post) => post.at.epochMilliseconds)
          ]
          return new Scheduled({
            suggestion,
            warnings: scheduleWarnings(at.epochMilliseconds, times, clock, isOriginal(suggestion.kind))
          })
        }
      )

      const unschedule = Effect.fn("Suggestions.unschedule")((userId: UserId, by: Origin, id: SuggestionId) =>
        move(userId, by, id, {
          to: () => "kept",
          allowed: (row) => row.status === "scheduled",
          changes: () => ({ scheduledAt: null }),
          event: () => ({ kind: "unscheduled" })
        })
      )

      const skip = Effect.fn("Suggestions.skip")((
        userId: UserId,
        by: Origin,
        id: SuggestionId,
        reasons: ReadonlyArray<SkipReason>,
        note: string | undefined
      ) =>
        move(userId, by, id, {
          to: () => "skipped",
          changes: () => ({ scheduledAt: null }),
          event: () => ({ kind: "skipped", reasons, note: note ?? null })
        })
      )

      const restore = Effect.fn("Suggestions.restore")(function*(userId: UserId, by: Origin, id: SuggestionId) {
        const [skipped] = yield* db.select({ at: suggestionEvents.at }).from(suggestionEvents).where(and(
          eq(suggestionEvents.userId, userId as `user_${string}`),
          eq(suggestionEvents.suggestionId, id as `suggestion_${string}`),
          eq(suggestionEvents.kind, "skipped")
        )).orderBy(desc(suggestionEvents.at)).limit(1).pipe(Effect.orDie)
        return yield* move<Conflict>(userId, by, id, {
          to: () => "proposed",
          allowed: (row) => row.status === "skipped",
          refuse: (_, now) =>
            skipped === undefined || restorable(skipped.at, now)
              ? undefined
              : new Conflict({ reason: "restoreWindowPassed" }),
          event: () => ({ kind: "restored" })
        })
      })

      const note = Effect.fn("Suggestions.note")(
        (userId: UserId, by: Origin, id: SuggestionId, text: string | null) =>
          move(userId, by, id, {
            to: (row) => row.status,
            allowed: () => true,
            changes: () => ({ lastNote: text }),
            event: () => ({ kind: "noted", text })
          }).pipe(Effect.catchTag("Conflict", Effect.die))
      )

      const withdraw = Effect.fn("Suggestions.withdraw")(
        function*(userId: UserId, by: Origin, id: SuggestionId, why: string) {
          if (by.kind === "owner") return yield* new Conflict({ reason: "statusNotAllowed" })
          return yield* move(userId, by, id, { to: () => "withdrawn", event: () => ({ kind: "withdrawn", why }) })
        }
      )

      const expire = Effect.gen(function*() {
        const now = yield* DateTime.now
        const due = yield* db.select({ userId: suggestions.userId, id: suggestions.id }).from(suggestions).where(and(
          inArray(suggestions.status, [...OpenStatus.literals]),
          lt(suggestions.expiresAt, now)
        )).pipe(Effect.orDie)
        for (const row of due) {
          yield* move(row.userId as UserId, EXPIRY, row.id as SuggestionId, {
            to: () => "expired",
            event: () => ({ kind: "expired" })
          }).pipe(
            // Moved meanwhile (posted, skipped): nothing to expire.
            Effect.catchTag("Conflict", () => Effect.void),
            Effect.orDie
          )
        }
        return due.length
      }).pipe(Effect.withSpan("Suggestions.expire"))

      return Suggestions.of({
        create,
        list,
        get,
        update,
        edit,
        keep,
        schedule,
        unschedule,
        skip,
        restore,
        note,
        withdraw,
        expire
      })
    })
  )
}
