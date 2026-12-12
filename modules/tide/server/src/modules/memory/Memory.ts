import { MemoryDetail } from "@envoyos/tide-domain/api/MemoryApi"
import { Conflict, Forbidden, InvalidRequest, NotEnoughSignals, NotFound } from "@envoyos/tide-domain/Errors"
import { LiveEvent } from "@envoyos/tide-domain/events/LiveEvent"
import type { AccountId, MemoryId, UserId, XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import type { MemoryEventData } from "@envoyos/tide-domain/memory/Events"
import {
  type Evidence,
  isSingleValued,
  type MemoryChanges,
  type MemoryEntry,
  type MemoryField,
  type MemoryInput,
  type MemoryKind,
  type MemoryScope,
  type MemoryStatus
} from "@envoyos/tide-domain/memory/Memory"
import { promotion, PROPOSED_TTL, retirement, seenAfter, statusOnArrival } from "@envoyos/tide-domain/memory/Promotion"
import type { Origin } from "@envoyos/tide-domain/Origin"
import { and, asc, desc, eq, inArray, isNotNull, isNull, lt, ne, sql } from "drizzle-orm"
import { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as SqlError from "effect/sql/SqlError"
import { fromString, toUUID, typeid } from "typeid-js"
import { Database, type Transaction } from "../../platform/db/Database.ts"
import { before, cursorOf, DEFAULT_PAGE_SIZE, type Page, pageOf } from "../../platform/db/Keyset.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { LiveEvents } from "../events/LiveEvents.ts"
import { checkEvidence } from "./Evidence.ts"
import { type Row, toEntry, toEvent } from "./MemoryRows.ts"
import { memory, memoryEvents } from "./tables.ts"

const EXPIRY: Origin = { kind: "server", reason: "expiry" }

/**
 * What `list` filters by; statuses default to active and proposed.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface MemoryQuery {
  readonly scope?: MemoryScope | undefined
  readonly account?: AccountId | undefined
  readonly person?: XUserId | undefined
  readonly post?: XPostId | undefined
  readonly kind?: MemoryKind | undefined
  readonly statuses?: ReadonlyArray<MemoryStatus> | undefined
  readonly field?: MemoryField | undefined
  readonly pageSize?: number | undefined
  readonly pageToken?: string | undefined
}

// Two writers making the same brief field active at once: the unique index refuses the second, which retries. Drizzle
// wraps the client's failure in a `Cause`.
const isFieldTaken = (error: unknown) => {
  if (!(error instanceof EffectDrizzleQueryError) || !Cause.isCause(error.cause)) return false
  const failure = Cause.squash(error.cause)
  return SqlError.isSqlError(failure) && failure.reason._tag === "UniqueViolation" &&
    failure.reason.constraint === "memory_user_brief_active_idx"
}

type Refusal = NotFound | Conflict | InvalidRequest | NotEnoughSignals | Forbidden

const isRefusal = (error: unknown): error is Refusal =>
  error instanceof NotFound || error instanceof Conflict || error instanceof InvalidRequest ||
  error instanceof NotEnoughSignals || error instanceof Forbidden

/**
 * Memory: what tide knows about the user, their accounts, people and posts. Entries arrive active or proposed by who
 * wrote them (`statusOnArrival`), are reinforced and contradicted by evidence the user owns, promoted, rejected,
 * edited, retired (or, by an agent on the owner's entry, proposed for retiring) and restored, and every change is
 * kept as an event. A single-valued field (each brief field, a person's reply rule) keeps one active entry: making
 * one active retires the other, and the entry it supersedes, in the same transaction.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Memory extends Context.Service<Memory, {
  readonly write: (userId: UserId, by: Origin, input: MemoryInput) => Effect.Effect<MemoryEntry, NotFound | Conflict>
  readonly list: (userId: UserId, query: MemoryQuery) => Effect.Effect<Page<MemoryEntry>, NotFound | InvalidRequest>
  readonly get: (userId: UserId, id: MemoryId) => Effect.Effect<MemoryDetail, NotFound>
  readonly edit: (
    userId: UserId,
    by: Origin,
    id: MemoryId,
    changes: MemoryChanges
  ) => Effect.Effect<MemoryEntry, NotFound | Conflict | InvalidRequest>
  readonly reinforce: (
    userId: UserId,
    by: Origin,
    id: MemoryId,
    evidence: ReadonlyArray<Evidence>
  ) => Effect.Effect<MemoryEntry, NotFound | Conflict>
  readonly contradict: (
    userId: UserId,
    by: Origin,
    id: MemoryId,
    evidence: ReadonlyArray<Evidence>
  ) => Effect.Effect<MemoryEntry, NotFound | Conflict>
  readonly promote: (
    userId: UserId,
    by: Origin,
    id: MemoryId
  ) => Effect.Effect<MemoryEntry, NotFound | Conflict | NotEnoughSignals | Forbidden>
  /** Returns a promoted entry to proposals unless it has since changed. */
  readonly undoPromotion: (userId: UserId, id: MemoryId) => Effect.Effect<MemoryEntry, NotFound | Conflict>
  /** Rejects a proposal (retiring it), or the retire proposal on an active entry (keeping it). */
  readonly reject: (
    userId: UserId,
    by: Origin,
    id: MemoryId,
    why: string | undefined
  ) => Effect.Effect<MemoryEntry, NotFound | Conflict>
  /** Retires an entry, or proposes retiring it when an agent retires what the owner wrote (`why` required then). */
  readonly retire: (
    userId: UserId,
    by: Origin,
    id: MemoryId,
    why: string | undefined
  ) => Effect.Effect<MemoryEntry, NotFound | Conflict | InvalidRequest>
  readonly restore: (
    userId: UserId,
    by: Origin,
    id: MemoryId
  ) => Effect.Effect<MemoryEntry, NotFound | Conflict | Forbidden>
  /** Retires temporary facts past `expires_at` and proposals untouched for 30 days, for every user. Returns how many. */
  readonly expire: Effect.Effect<number>
}>()("@envoyos/tide-server/Memory") {
  static readonly layer = Layer.effect(
    Memory,
    Effect.gen(function*() {
      const db = yield* Database
      const accounts = yield* Accounts
      const live = yield* LiveEvents
      const owned = (userId: UserId, id: string) =>
        and(eq(memory.userId, userId as `user_${string}`), eq(memory.id, id as `memory_${string}`))

      const record = (
        tx: Transaction,
        userId: UserId,
        memoryId: string,
        by: Origin,
        data: MemoryEventData,
        at: DateTime.Utc
      ) =>
        tx.insert(memoryEvents).values({
          userId: userId as `user_${string}`,
          id: typeid("mevent").toString() as `mevent_${string}`,
          memoryId: memoryId as `memory_${string}`,
          at,
          by,
          kind: data.kind,
          data
        })

      // Before `entry` becomes active: the other active entry of its single-valued field and target, and the entry it
      // supersedes, retired as replaced by it.
      const activate = Effect.fnUntraced(function*(
        tx: Transaction,
        userId: UserId,
        entry: Pick<
          Row,
          "id" | "scope" | "field" | "accountId" | "xUserId" | "supersedes"
        >,
        by: Origin,
        now: DateTime.Utc
      ) {
        const user = userId as `user_${string}`
        const replaced = new Set<string>()

        if (isSingleValued(entry.field)) {
          const rows = yield* tx.select({ id: memory.id }).from(memory).where(and(
            eq(memory.userId, user),
            eq(memory.status, "active"),
            eq(memory.scope, entry.scope),
            eq(memory.field, entry.field!),
            ne(memory.id, entry.id),
            entry.accountId === null ? isNull(memory.accountId) : eq(memory.accountId, entry.accountId),
            entry.scope === "person" ? eq(memory.xUserId, entry.xUserId ?? "") : undefined
          )).for("update")
          for (const row of rows) replaced.add(row.id)
        }
        if (entry.supersedes !== null) {
          const [old] = yield* tx.select({ status: memory.status }).from(memory).where(owned(userId, entry.supersedes))
            .for("update")
          if (old?.status === "active") replaced.add(entry.supersedes)
        }

        for (const id of replaced) {
          yield* tx.update(memory).set({ status: "retired", decidedAt: now, updatedAt: now }).where(owned(userId, id))
          yield* record(
            tx,
            userId,
            id,
            by,
            { kind: "retired", why: "replaced", supersededBy: entry.id as MemoryId },
            now
          )
        }
        return [...replaced]
      })

      const settle = <A, E>(effect: Effect.Effect<A, E>): Effect.Effect<A, Extract<E, Refusal> | Conflict> =>
        Effect.catch(effect, (error): Effect.Effect<never, Extract<E, Refusal> | Conflict> =>
          isRefusal(error)
            ? Effect.fail(error as Extract<E, Refusal>)
            : isFieldTaken(error)
            ? Effect.fail(new Conflict({ reason: "fieldTaken" }))
            : Effect.die(error))

      const announce = (userId: UserId, ids: ReadonlyArray<string>, status: MemoryStatus) =>
        Effect.forEach(
          ids,
          (id) => live.publish(userId, LiveEvent.cases.MemoryChanged.make({ memoryId: id as MemoryId, status })),
          {
            discard: true
          }
        )

      // One change, in a transaction holding the entry's row: `step` decides it (or refuses, or returns nothing to
      // leave the row as it is), then the row and its event are written together.
      const change = Effect.fnUntraced(function*<E>(
        userId: UserId,
        by: Origin,
        id: MemoryId,
        step: (tx: Transaction, row: Row, now: DateTime.Utc) => Effect.Effect<
          | { readonly set: Partial<Row>; readonly event: MemoryEventData; readonly replaced?: ReadonlyArray<string> }
          | undefined,
          E
        >
      ) {
        const now = yield* DateTime.now
        const changed = yield* settle(db.transaction(Effect.fnUntraced(function*(tx) {
          const [current] = yield* tx.select().from(memory).where(owned(userId, id)).for("update")
          if (current === undefined) return yield* new NotFound({ resource: "memory", id })
          const decided = yield* step(tx, current, now)
          if (decided === undefined) return { row: current, replaced: [], moved: false }
          const [next] = yield* tx.update(memory).set({ ...decided.set, updatedAt: now }).where(owned(userId, id))
            .returning()
          yield* record(tx, userId, id, by, decided.event, now)
          return { row: next!, replaced: decided.replaced ?? [], moved: true }
        })))
        if (changed.moved) {
          yield* announce(userId, changed.replaced, "retired")
          yield* announce(userId, [id], changed.row.status)
        }
        return { entry: toEntry(changed.row), moved: changed.moved }
      })

      const write = Effect.fn("Memory.write")(function*(userId: UserId, by: Origin, input: MemoryInput) {
        if (input.account !== undefined) yield* accounts.get(userId, input.account)
        if (input.supersedes !== undefined) {
          const [old] = yield* db.select({ id: memory.id }).from(memory).where(owned(userId, input.supersedes)).pipe(
            Effect.orDie
          )
          if (old === undefined) return yield* new NotFound({ resource: "memory", id: input.supersedes })
        }
        yield* checkEvidence(db, userId, input.evidence ?? [])

        const now = yield* DateTime.now
        const status = statusOnArrival(by.kind, input.kind, input.source, 1)
        const id = typeid("memory").toString() as `memory_${string}`
        const target = {
          id,
          scope: input.scope,
          kind: input.kind,
          field: input.field ?? null,
          accountId: (input.account ?? null) as `account_${string}` | null,
          xUserId: input.person ?? null,
          supersedes: (input.supersedes ?? null) as `memory_${string}` | null
        }

        const { replaced, row } = yield* settle(db.transaction(Effect.fnUntraced(function*(tx) {
          const replaced = status === "active" ? yield* activate(tx, userId, target, by, now) : []
          const [row] = yield* tx.insert(memory).values({
            ...target,
            userId: userId as `user_${string}`,
            postId: input.post ?? null,
            text: input.text,
            data: input.data ?? null,
            status,
            source: input.source,
            evidence: [
              ...(input.evidence ?? []),
              ...(input.quote === undefined ? [] : [{ type: "message" as const, quote: input.quote }])
            ],
            confidence: input.confidence ?? null,
            seenCount: 1,
            author: by,
            retireProposal: null,
            expiresAt: input.expiresAt ?? null,
            createdAt: now,
            updatedAt: now,
            decidedAt: status === "active" ? now : null
          }).returning()
          yield* record(tx, userId, id, by, { kind: "created", status }, now)
          return { replaced, row: row! }
        })))

        yield* announce(userId, replaced, "retired")
        yield* announce(userId, [id], status)
        return toEntry(row)
      })

      const list = Effect.fn("Memory.list")(function*(userId: UserId, query: MemoryQuery) {
        if (query.account !== undefined) yield* accounts.get(userId, query.account)
        const cursor = yield* cursorOf(query.pageToken)
        const size = query.pageSize ?? DEFAULT_PAGE_SIZE
        const statuses = query.statuses === undefined || query.statuses.length === 0
          ? ["active", "proposed"] as const
          : query.statuses
        const key = sql<string>`${memory.id}::text`

        const rows = yield* db.select().from(memory).where(and(
          eq(memory.userId, userId as `user_${string}`),
          inArray(memory.status, [...statuses]),
          query.scope === undefined ? undefined : eq(memory.scope, query.scope),
          query.account === undefined ? undefined : eq(memory.accountId, query.account as `account_${string}`),
          query.person === undefined ? undefined : eq(memory.xUserId, query.person),
          query.post === undefined ? undefined : eq(memory.postId, query.post),
          query.kind === undefined ? undefined : eq(memory.kind, query.kind),
          query.field === undefined ? undefined : eq(memory.field, query.field),
          before(memory.updatedAt, key, cursor)
        )).orderBy(desc(memory.updatedAt), desc(key)).limit(size + 1).pipe(Effect.orDie)

        return pageOf(
          rows,
          size,
          (row) => ({ at: row.updatedAt.epochMilliseconds, key: toUUID(fromString(row.id, "memory")) }),
          (page) => page.map(toEntry)
        )
      })

      const get = Effect.fn("Memory.get")(function*(userId: UserId, id: MemoryId) {
        const [row] = yield* db.select().from(memory).where(owned(userId, id)).pipe(Effect.orDie)
        if (row === undefined) return yield* new NotFound({ resource: "memory", id })
        const events = yield* db.select().from(memoryEvents).where(and(
          eq(memoryEvents.userId, userId as `user_${string}`),
          eq(memoryEvents.memoryId, id as `memory_${string}`)
        )).orderBy(asc(memoryEvents.at), asc(memoryEvents.id)).pipe(Effect.orDie)
        return new MemoryDetail({ entry: toEntry(row), events: events.map(toEvent) })
      })

      const edit = Effect.fn("Memory.edit")(
        function*(userId: UserId, by: Origin, id: MemoryId, changes: MemoryChanges) {
          const { entry } = yield* change(
            userId,
            by,
            id,
            Effect.fnUntraced(function*(_tx, row) {
              if (row.status === "retired") return yield* new Conflict({ reason: "statusNotAllowed" })
              if (changes.data !== undefined && changes.data._tag !== row.field) {
                return yield* new InvalidRequest({ field: "data", problem: "invalid" })
              }
              const after = { text: changes.text ?? row.text, data: changes.data ?? row.data }
              return {
                set: { ...after, ...(changes.expiresAt === undefined ? {} : { expiresAt: changes.expiresAt }) },
                event: { kind: "edited" as const, before: { text: row.text, data: row.data }, after }
              }
            })
          )
          return entry
        }
      )

      const signal = (signal: "reinforce" | "contradict") =>
        Effect.fn(`Memory.${signal}`)(
          function*(userId: UserId, by: Origin, id: MemoryId, evidence: ReadonlyArray<Evidence>) {
            yield* checkEvidence(db, userId, evidence)
            const { entry } = yield* change(
              userId,
              by,
              id,
              Effect.fnUntraced(function*(_tx, row) {
                if (row.status === "retired") return yield* new Conflict({ reason: "statusNotAllowed" })
                const seenCount = seenAfter(row.seenCount, signal)
                return {
                  set: { seenCount, evidence: [...row.evidence, ...evidence] },
                  event: {
                    kind: signal === "reinforce" ? "reinforced" as const : "contradicted" as const,
                    evidence,
                    seenCount
                  }
                }
              })
            )
            return entry
          }
        )

      const promote = Effect.fn("Memory.promote")(function*(userId: UserId, by: Origin, id: MemoryId) {
        const { entry } = yield* change(
          userId,
          by,
          id,
          Effect.fnUntraced(function*(tx, row, now) {
            if (row.status !== "proposed") return yield* new Conflict({ reason: "statusNotAllowed" })
            const allowed = promotion(row, by.kind)
            if (allowed._tag === "NotEnoughSignals") {
              return yield* new NotEnoughSignals({ id, seenCount: allowed.seenCount, needed: allowed.needed })
            }
            if (allowed._tag === "OwnerOnly") return yield* new Forbidden({ reason: "ownerOnly" })
            const replaced = yield* activate(tx, userId, row, by, now)
            return {
              set: { status: "active" as const, decidedAt: now },
              event: { kind: "promoted" as const },
              replaced
            }
          })
        )
        return entry
      })

      const undoPromotion = Effect.fn("Memory.undoPromotion")(function*(userId: UserId, id: MemoryId) {
        const { entry } = yield* change(
          userId,
          { kind: "owner" },
          id,
          Effect.fnUntraced(function*(tx, row) {
            const [latest] = yield* tx.select({ kind: memoryEvents.kind }).from(memoryEvents).where(and(
              eq(memoryEvents.userId, row.userId),
              eq(memoryEvents.memoryId, row.id)
            )).orderBy(desc(memoryEvents.at), desc(memoryEvents.id)).limit(1).pipe(Effect.orDie)
            if (row.status !== "active" || latest?.kind !== "promoted") {
              return yield* new Conflict({ reason: "statusNotAllowed" })
            }
            return { set: { status: "proposed" as const, decidedAt: null }, event: { kind: "demoted" as const } }
          })
        )
        return entry
      })

      const reject = Effect.fn("Memory.reject")(
        function*(userId: UserId, by: Origin, id: MemoryId, why: string | undefined) {
          const { entry } = yield* change(
            userId,
            by,
            id,
            Effect.fnUntraced(function*(_tx, row, now) {
              const event = { kind: "rejected" as const, why: why ?? null }
              if (row.status === "proposed") {
                return { set: { status: "retired" as const, decidedAt: now }, event }
              }
              if (row.status === "active" && row.retireProposal !== null) {
                return { set: { retireProposal: null }, event }
              }
              return yield* new Conflict({ reason: "statusNotAllowed" })
            })
          )
          return entry
        }
      )

      const retire = Effect.fn("Memory.retire")(
        function*(userId: UserId, by: Origin, id: MemoryId, why: string | undefined) {
          const { entry } = yield* change(
            userId,
            by,
            id,
            Effect.fnUntraced(function*(_tx, row, now) {
              if (row.status === "retired") return yield* new Conflict({ reason: "statusNotAllowed" })
              if (retirement(row, by.kind) === "retire") {
                return {
                  set: { status: "retired" as const, retireProposal: null, decidedAt: now },
                  event: { kind: "retired" as const, why: why ?? null, supersededBy: null }
                }
              }
              if (why === undefined) return yield* new InvalidRequest({ field: "why", problem: "missing" })
              return {
                set: { retireProposal: { why, by, at: now } },
                event: { kind: "retireProposed" as const, why }
              }
            })
          )
          return entry
        }
      )

      const restore = Effect.fn("Memory.restore")(function*(userId: UserId, by: Origin, id: MemoryId) {
        if (by.kind !== "owner") return yield* new Forbidden({ reason: "ownerOnly" })
        const { entry } = yield* change(
          userId,
          by,
          id,
          Effect.fnUntraced(function*(tx, row, now) {
            if (row.status !== "retired") return yield* new Conflict({ reason: "statusNotAllowed" })
            const replaced = yield* activate(tx, userId, row, by, now)
            return {
              set: { status: "active" as const, decidedAt: now },
              event: { kind: "restored" as const },
              replaced
            }
          })
        )
        return entry
      })

      const expire = Effect.gen(function*() {
        const now = yield* DateTime.now
        const untouchedSince = DateTime.subtractDuration(now, PROPOSED_TTL)
        const due = yield* db.select({ userId: memory.userId, id: memory.id }).from(memory).where(
          sql`(${and(eq(memory.status, "active"), lt(memory.expiresAt, now))}) or (${
            and(eq(memory.status, "proposed"), lt(memory.updatedAt, untouchedSince))
          }) or (${
            and(eq(memory.status, "active"), isNotNull(memory.retireProposal), lt(memory.updatedAt, untouchedSince))
          })`
        ).pipe(Effect.orDie)

        let expired = 0
        for (const { id, userId } of due) {
          const { moved } = yield* change(
            userId as UserId,
            EXPIRY,
            id as MemoryId,
            Effect.fnUntraced(function*(_tx, row, at) {
              if (row.status === "active" && row.expiresAt !== null && DateTime.isLessThan(row.expiresAt, at)) {
                return {
                  set: { status: "retired" as const, retireProposal: null, decidedAt: at },
                  event: { kind: "expired" as const, reason: "expiresAt" as const }
                }
              }
              // Touched meanwhile (reinforced, accepted, edited): no longer due.
              if (!DateTime.isLessThan(row.updatedAt, untouchedSince)) return undefined
              if (row.status === "proposed") {
                return {
                  set: { status: "retired" as const, decidedAt: at },
                  event: { kind: "expired" as const, reason: "untouched" as const }
                }
              }
              if (row.status === "active" && row.retireProposal !== null) {
                return {
                  set: { retireProposal: null },
                  event: { kind: "expired" as const, reason: "untouched" as const }
                }
              }
              return undefined
            })
          ).pipe(Effect.orDie)
          if (moved) expired += 1
        }
        return expired
      }).pipe(Effect.withSpan("Memory.expire"))

      return Memory.of({
        write,
        list,
        get,
        edit,
        reinforce: signal("reinforce"),
        contradict: signal("contradict"),
        promote,
        undoPromotion,
        reject,
        retire,
        restore,
        expire
      })
    })
  )
}
