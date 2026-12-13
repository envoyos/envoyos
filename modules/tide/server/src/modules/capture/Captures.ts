import { IngestReceipt, MAX_BATCH_RECORDS } from "@envoyos/tide-domain/capture/Capture"
import { CAPTURE_HEALTH_DAYS, CaptureHealth, type OperationHealth } from "@envoyos/tide-domain/capture/CaptureHealth"
import { driftOf } from "@envoyos/tide-domain/capture/Drift"
import { InvalidRequest } from "@envoyos/tide-domain/Errors"
import { type AccountId, type DeviceId, RequestId, type UserId } from "@envoyos/tide-domain/Ids"
import { captureRule, isBackground } from "@envoyos/tide-x/Operations"
import { PARSER_VERSION } from "@envoyos/tide-x/ParserVersion"
import { and, desc, eq, gte, inArray, isNotNull, lt } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Predicate from "effect/Predicate"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import * as WorkflowEngine from "effect/workflow/WorkflowEngine"
import { gunzipSync, gzipSync } from "node:zlib"
import { typeid } from "typeid-js"
import { Database } from "../../platform/db/Database.ts"
import { ObjectStorage } from "../../platform/storage/ObjectStorage.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { settings } from "../settings/tables.ts"
import { fateOf } from "./BatchRecords.ts"
import { CaptureParsing } from "./CaptureParsing.ts"
import { ParseCapture } from "./ParseCapture.ts"
import { CLOCK_SKEW_MS } from "./Readings.ts"
import { captureOperations, captures, unknownOperations } from "./tables.ts"

/**
 * The most a batch may hold once unzipped: a guard against a small upload that unzips into gigabytes.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const MAX_UNZIPPED_BYTES = 64 * 1024 * 1024

const invalid = (field: string, problem: InvalidRequest["problem"] = "invalid") =>
  new InvalidRequest({ field, problem })

/**
 * Uploaded captures: received from the extension and stored in object storage before anything reads them (every
 * record but those tide must refuse, records it can't read yet included), then parsed in the background; parsed again
 * for an account the user adds later, or by a rebuild; kept for the user's capture retention, forever unless they set
 * one.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Captures extends Context.Service<Captures, {
  /**
   * Stores a gzipped `CaptureBatch` from one of the user's devices and starts parsing it. The same batch again is a
   * duplicate, stored once. A batch is refused only when it can't be read as one at all (not gzip, not JSON, no batch
   * id, no records or too many) or unzips past {@link MAX_UNZIPPED_BYTES} (`outOfRange`: send it in smaller batches).
   */
  readonly receive: (
    userId: UserId,
    deviceId: DeviceId,
    upload: Uint8Array
  ) => Effect.Effect<IngestReceipt, InvalidRequest>
  /** Parses again the user's captures with records of X accounts they hadn't added: called when they add one. */
  readonly attributePending: (userId: UserId) => Effect.Effect<void>
  /**
   * How capture is going for each of the user's active accounts over the last week: the last batch, how many arrived,
   * and the operations that failed to parse, most failures first; with the batches that failed outright, parsed in
   * part, held records tide couldn't read or came from an X account the user hasn't added; whether X changed what it
   * sends (each operation's drift, by the current parser), and requests tide doesn't read on pages it does.
   */
  readonly health: (userId: UserId) => Effect.Effect<CaptureHealth>
  /** Deletes the captures of users who set a retention, past it, with their stored batches; returns how many. */
  readonly resume: Effect.Effect<void>
  readonly sweep: Effect.Effect<number>
}>()("@envoyos/tide-server/Captures") {
  static readonly layer = Layer.effect(
    Captures,
    Effect.gen(function*() {
      const db = yield* Database
      const storage = yield* ObjectStorage
      const parsing = yield* CaptureParsing
      const accounts = yield* Accounts
      const engine = yield* WorkflowEngine.WorkflowEngine

      const receiptOf = (row: typeof captures.$inferSelect, duplicate: boolean) =>
        new IngestReceipt({
          captureId: row.id as IngestReceipt["captureId"],
          kept: row.kept,
          dropped: row.dropped,
          refused: row.refused,
          quarantined: row.quarantined,
          duplicate
        })

      const existing = (userId: UserId, batchId: string) =>
        db.select().from(captures).where(
          and(eq(captures.userId, userId as `user_${string}`), eq(captures.batchId, batchId))
        )
          .pipe(Effect.map((rows) => rows[0]), Effect.orDie)

      const dispatch = (userId: string, captureId: string) =>
        ParseCapture.execute({ userId, captureId }, { discard: true }).pipe(
          Effect.provideService(WorkflowEngine.WorkflowEngine, engine)
        )

      // A crash after commit can leave a batch without a workflow. The capture ID deduplicates resubmission.
      const resume = Effect.gen(function*() {
        const cutoff = DateTime.subtract(yield* DateTime.now, { minutes: 2 })
        const pending = yield* db.select({ userId: captures.userId, id: captures.id }).from(captures)
          .where(and(eq(captures.status, "stored"), lt(captures.receivedAt, cutoff)))
          .orderBy(captures.receivedAt).limit(100).pipe(Effect.orDie)

        yield* Effect.forEach(pending, (row) => dispatch(row.userId, row.id), { concurrency: 4, discard: true })
      })

      const receive = Effect.fn("Captures.receive")(function*(userId: UserId, deviceId: DeviceId, upload: Uint8Array) {
        const unzipped = Result.try({
          try: () => gunzipSync(upload, { maxOutputLength: MAX_UNZIPPED_BYTES }).toString("utf8"),
          catch: (error) => Predicate.hasProperty(error, "code") && error.code === "ERR_BUFFER_TOO_LARGE"
        })
        if (Result.isFailure(unzipped)) return yield* invalid("body", unzipped.failure ? "outOfRange" : "invalid")
        const json = Result.try(() => JSON.parse(unzipped.success) as unknown)
        if (Result.isFailure(json)) return yield* invalid("batch")

        // Only the envelope must read: each record is sorted on its own, so one tide can't read never costs the rest.
        const envelope = json.success
        const batchId = Predicate.hasProperty(envelope, "batchId") ? envelope.batchId : undefined
        const records = Predicate.hasProperty(envelope, "records") ? envelope.records : undefined
        const extension = Predicate.hasProperty(envelope, "extension") && Predicate.isString(envelope.extension)
          ? envelope.extension
          : "unknown"
        if (!Predicate.isString(batchId) || !Schema.is(RequestId)(batchId) || !Array.isArray(records)) {
          return yield* invalid("batch")
        }
        if (records.length === 0) return yield* invalid("batch")
        if (records.length > MAX_BATCH_RECORDS) return yield* invalid("batch", "outOfRange")

        const before = yield* existing(userId, batchId)
        if (before !== undefined) return receiptOf(before, true)

        // What tide keeps: what's on screen and done, responses it parses or will, and records it can't read yet;
        // never what it must refuse.
        const fates = records.map(fateOf)
        const kept = fates.flatMap((fate) =>
          fate._tag === "Kept" ? [fate.record] : fate._tag === "Quarantined" ? [fate.raw] : []
        )
        const count = (tag: string) => fates.filter((fate) => fate._tag === tag).length

        const now = yield* DateTime.now
        const id = typeid("capture").toString() as `capture_${string}`
        const storageKey = `users/${userId}/captures/${DateTime.formatIso(now).slice(0, 10)}/${id}.json.gz`
        const sentAt = Predicate.hasProperty(envelope, "sentAt") && Predicate.isNumber(envelope.sentAt)
          ? envelope.sentAt
          : undefined
        // The device and arrival time ride with the records, so `CaptureRestore` can rebuild this row from the bucket.
        const body = gzipSync(JSON.stringify({
          batchId,
          extension,
          deviceId,
          receivedAt: now.epochMilliseconds,
          ...(sentAt === undefined ? {} : { sentAt }),
          records: kept
        }))
        yield* storage.put(storageKey, { body, contentType: "application/gzip" }).pipe(Effect.orDie)

        // The browser's clock off from tide's: its records' times are moved by the difference when parsed.
        const skewed = sentAt !== undefined && Math.abs(sentAt - now.epochMilliseconds) >= CLOCK_SKEW_MS
        const [row] = yield* db.insert(captures).values({
          userId: userId as `user_${string}`,
          id,
          deviceId: deviceId as `device_${string}`,
          batchId,
          extension,
          receivedAt: now,
          kept: kept.length,
          dropped: count("Dropped"),
          refused: count("Refused"),
          quarantined: count("Quarantined"),
          bytes: body.length,
          storageKey,
          status: "stored",
          attributed: false,
          flags: skewed ? ["clockSkew"] : []
        }).onConflictDoNothing().returning().pipe(Effect.orDie)
        // The same batch arrived twice at once: the other upload stored it.
        if (row === undefined) {
          yield* storage.delete(storageKey).pipe(Effect.orDie)
          const other = yield* existing(userId, batchId)
          return receiptOf(other!, true)
        }

        yield* dispatch(userId, id)
        return receiptOf(row, false)
      })

      const attributePending = Effect.fn("Captures.attributePending")(function*(userId: UserId) {
        const pending = yield* db.select({ id: captures.id }).from(captures).where(and(
          eq(captures.userId, userId as `user_${string}`),
          eq(captures.attributed, false),
          inArray(captures.status, ["parsed", "partial"])
        )).pipe(Effect.orDie)
        for (const { id } of pending) yield* parsing.parse(userId, id as IngestReceipt["captureId"])
      })

      const sweep = Effect.gen(function*() {
        const now = yield* DateTime.now
        // Only users who chose a retention: everyone else's captures are kept forever.
        const keeping = yield* db.select({ userId: settings.userId, days: settings.captureRetentionDays })
          .from(settings).where(isNotNull(settings.captureRetentionDays)).pipe(Effect.orDie)
        let deleted = 0
        for (const { days, userId } of keeping) {
          const cutoff = DateTime.subtract(now, { days: days! })
          const old = yield* db.select({ id: captures.id, storageKey: captures.storageKey }).from(captures)
            .where(and(eq(captures.userId, userId), lt(captures.receivedAt, cutoff))).pipe(Effect.orDie)
          for (const capture of old) {
            yield* storage.delete(capture.storageKey).pipe(Effect.orDie)
            yield* db.delete(captures).where(and(eq(captures.userId, userId), eq(captures.id, capture.id)))
              .pipe(Effect.orDie)
          }
          deleted += old.length
        }
        return deleted
      }).pipe(Effect.withSpan("Captures.sweep"))

      const health = Effect.fn("Captures.health")(function*(userId: UserId) {
        const owner = userId as `user_${string}`
        const since = DateTime.subtract(yield* DateTime.now, { days: CAPTURE_HEALTH_DAYS })
        const active = yield* accounts.list(userId)
        const batches = yield* db.select({
          accountIds: captures.accountIds,
          receivedAt: captures.receivedAt,
          status: captures.status,
          attributed: captures.attributed,
          quarantined: captures.quarantined
        }).from(captures).where(eq(captures.userId, owner))
        const operations = yield* db.select({
          accountIds: captures.accountIds,
          at: captures.capturedTo,
          receivedAt: captures.receivedAt,
          operation: captureOperations.operation,
          responses: captureOperations.responses,
          items: captureOperations.items,
          failures: captureOperations.failures,
          firstFailure: captureOperations.firstFailure,
          parserVersion: captureOperations.parserVersion
        }).from(captureOperations).innerJoin(
          captures,
          and(eq(captures.userId, captureOperations.userId), eq(captures.id, captureOperations.captureId))
        ).where(and(eq(captureOperations.userId, owner), gte(captures.receivedAt, since)))
        const unknown = yield* db.select().from(unknownOperations).where(and(
          eq(unknownOperations.userId, owner),
          gte(unknownOperations.seenAt, since),
          isNotNull(unknownOperations.pageKind)
        )).orderBy(desc(unknownOperations.seenAt))

        const recent = batches.filter((batch) => DateTime.isGreaterThanOrEqualTo(batch.receivedAt, since))
        // Drift is the current parser's: what an older one failed at says nothing about what it reads now.
        const drift = driftOf(
          operations.filter((row) => row.parserVersion === PARSER_VERSION).map((row) => ({
            operation: row.operation,
            at: row.at ?? row.receivedAt,
            items: row.items,
            failures: row.failures,
            firstFailure: row.firstFailure
          }))
        ).filter((each) => each.failed > 0 || each.streak > 0)
        const byOperation = new Map<string, Array<typeof unknown[number]>>()
        for (const row of unknown) {
          if (captureRule(row.operation) !== "dropped" || isBackground(row.operation)) continue
          byOperation.set(row.operation, [...(byOperation.get(row.operation) ?? []), row])
        }

        return new CaptureHealth({
          accounts: active.map((account) => {
            const mine = batches.filter((batch) => batch.accountIds.includes(account.id))
            const failing = new Map<string, { -readonly [K in keyof OperationHealth]: OperationHealth[K] }>()
            for (const row of operations) {
              if (!row.accountIds.includes(account.id) || row.failures === 0) continue
              const tally = failing.get(row.operation) ??
                { operation: row.operation, responses: 0, failures: 0, firstFailure: null }
              tally.responses += row.responses
              tally.failures += row.failures
              tally.firstFailure ??= row.firstFailure
              failing.set(row.operation, tally)
            }
            return {
              accountId: account.id as AccountId,
              lastCaptureAt: mine.reduce<DateTime.Utc | null>(
                (last, batch) =>
                  last === null || DateTime.isGreaterThan(batch.receivedAt, last) ? batch.receivedAt : last,
                null
              ),
              captures: mine.filter((batch) => DateTime.isGreaterThanOrEqualTo(batch.receivedAt, since)).length,
              failing: [...failing.values()].sort((a, b) => b.failures - a.failures)
            }
          }),
          failed: recent.filter((batch) => batch.status === "failed").length,
          unattributed:
            recent.filter((batch) => (batch.status === "parsed" || batch.status === "partial") && !batch.attributed)
              .length,
          partial: recent.filter((batch) => batch.status === "partial").length,
          quarantined: recent.filter((batch) => batch.quarantined > 0).length,
          drift,
          unknown: [...byOperation].map(([operation, rows]) => ({
            operation,
            count: rows.length,
            pageKinds: [...new Set(rows.flatMap((row) => row.pageKind === null ? [] : [row.pageKind]))].sort(),
            pagePaths: [...new Set(rows.map((row) => row.pagePath))].slice(0, 10),
            queryId: rows[0]!.queryId,
            variableKeys: rows[0]!.variableKeys,
            firstSeenAt: rows[rows.length - 1]!.seenAt,
            lastSeenAt: rows[0]!.seenAt
          })).sort((a, b) => b.count - a.count)
        })
      }, Effect.orDie)

      return Captures.of({ resume, receive, attributePending, health, sweep })
    })
  )
}
