import { driftOf } from "@envoyos/tide-domain/capture/Drift"
import type { UserId } from "@envoyos/tide-domain/Ids"
import { xChangedMessage, xFixedMessage, xUnknownMessage } from "@envoyos/tide-domain/notifications/DriftMessages"
import { dayOf } from "@envoyos/tide-domain/plan/Plan"
import { PARSER_VERSION } from "@envoyos/tide-x/ParserVersion"
import { and, count, desc, eq, gte, isNotNull, min, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as WorkflowEngine from "effect/workflow/WorkflowEngine"
import { Database } from "../../platform/db/Database.ts"
import { captureOperations, captures, unknownOperations } from "../capture/tables.ts"
import { type Message, Notifications } from "../notifications/Notifications.ts"
import { notificationLog } from "../notifications/tables.ts"
import { UserSettings } from "../settings/UserSettings.ts"
import { TriageDrift } from "./DriftTriage.ts"

/** Drift looks at the captures of the last two days. */
const WINDOW_DAYS = 2

/** An unknown operation is worth a message once seen this many times. */
const UNKNOWN_SEEN = 2

/**
 * Telegram's word when X changes what it sends, for one user: an operation the current parser can't read any more
 * (`driftOf`: at least a fifth of its latest capture's items failing, or three captures in a row with failures), once
 * per operation per day; that operation read again once its latest capture parses clean, once per alert; and the
 * requests on pages tide reads whose operation it doesn't know, seen first in the last day, once a day. All through
 * `Notifications` (switches, caps, quiet hours, keys sent once).
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class DriftAlerts extends Context.Service<DriftAlerts, {
  /** Sends what is due; returns how many messages went. */
  readonly xChanged: (userId: UserId) => Effect.Effect<number>
}>()("@envoyos/tide-server/DriftAlerts") {
  static readonly layer = Layer.effect(
    DriftAlerts,
    Effect.gen(function*() {
      const db = yield* Database
      const settings = yield* UserSettings
      const notifications = yield* Notifications
      const engine = yield* WorkflowEngine.WorkflowEngine

      const xChanged = Effect.fn("DriftAlerts.xChanged")(function*(userId: UserId) {
        const owner = userId as `user_${string}`
        const now = yield* DateTime.now
        const day = dayOf(now.epochMilliseconds, (yield* settings.get(userId)).timeZone)
        const since = DateTime.subtract(now, { days: WINDOW_DAYS })

        const parses = yield* db.select({
          operation: captureOperations.operation,
          capturedTo: captures.capturedTo,
          receivedAt: captures.receivedAt,
          items: captureOperations.items,
          failures: captureOperations.failures,
          firstFailure: captureOperations.firstFailure
        }).from(captureOperations).innerJoin(
          captures,
          and(eq(captures.userId, captureOperations.userId), eq(captures.id, captureOperations.captureId))
        ).where(and(
          eq(captureOperations.userId, owner),
          eq(captureOperations.parserVersion, PARSER_VERSION),
          gte(captures.receivedAt, since)
        )).pipe(Effect.orDie)
        const drift = driftOf(parses.map((row) => ({ ...row, at: row.capturedTo ?? row.receivedAt })))

        // A broken operation's alert names it, for the triage that follows the alert.
        const messages: Array<Message & { readonly broken?: string }> = []
        for (const operation of drift) {
          if (operation.broken) {
            messages.push({
              kind: "xChanged",
              key: `xChanged:${operation.operation}:${day}`,
              accountId: null,
              markdown: xChangedMessage(operation),
              broken: operation.operation
            })
            continue
          }
          if (operation.failed > 0) continue
          // Read clean again: said once for the latest alert about it.
          const prefix = `xChanged:${operation.operation}:`
          const [alerted] = yield* db.select({ key: notificationLog.key }).from(notificationLog).where(and(
            eq(notificationLog.userId, owner),
            sql`left(${notificationLog.key}, ${prefix.length}) = ${prefix}`
          )).orderBy(desc(notificationLog.sentAt)).limit(1).pipe(Effect.orDie)
          if (alerted === undefined) continue
          messages.push({
            kind: "xChanged",
            key: `xFixed:${alerted.key.slice(prefix.length)}:${operation.operation}`,
            accountId: null,
            markdown: xFixedMessage(operation.operation)
          })
        }

        const fresh = yield* db.select({
          operation: unknownOperations.operation,
          seen: count(),
          first: min(unknownOperations.seenAt),
          kinds: sql<Array<string>>`array_agg(distinct ${unknownOperations.pageKind})`
        }).from(unknownOperations).where(and(
          eq(unknownOperations.userId, owner),
          isNotNull(unknownOperations.pageKind)
        )).groupBy(unknownOperations.operation).pipe(Effect.orDie)
        const recent = fresh.filter((row) =>
          row.seen >= UNKNOWN_SEEN && row.first !== null &&
          DateTime.isGreaterThanOrEqualTo(row.first, DateTime.subtract(now, { days: 1 }))
        ).sort((a, b) => a.operation.localeCompare(b.operation))
        if (recent.length > 0) {
          messages.push({
            kind: "xChanged",
            key: `xUnknown:${day}`,
            accountId: null,
            markdown: xUnknownMessage(recent.map((row) => ({
              operation: row.operation,
              pageKinds: (row.kinds ?? []).filter((kind) => kind !== null).sort()
            })))
          })
        }

        let sent = 0
        for (const { broken, ...message } of messages) {
          const outcome = yield* notifications.send(userId, message)
          if (outcome._tag !== "Sent") continue
          sent += 1
          if (broken === undefined) continue
          // The server's model says what moved, once per alert, as a follow-up.
          yield* TriageDrift.execute({ userId, key: message.key, operation: broken }, { discard: true }).pipe(
            Effect.provideService(WorkflowEngine.WorkflowEngine, engine)
          )
        }
        return sent
      }, Effect.catchTag("Unavailable", () => Effect.succeed(0)))

      return DriftAlerts.of({ xChanged })
    })
  )
}
