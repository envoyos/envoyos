// The security log: what happened to a user's sign-in, sessions and devices, written in the transaction of the change
// (`record`), so a change never lands without its entry. The client is a salted hash of its address and what it was
// ("Chrome on Mac", or the device's name), never the address itself.
import { AuditEvent, type AuditEventKind } from "@envoyos/tide-domain/audit/AuditEvent"
import type { AuditEventId, UserId } from "@envoyos/tide-domain/Ids"
import { and, desc, eq, lt } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as Layer from "effect/Layer"
import * as Redacted from "effect/Redacted"
import { createHash } from "node:crypto"
import { typeid } from "typeid-js"
import { AppConfig } from "../../config/AppConfig.ts"
import { Database, type Executor } from "../../platform/db/Database.ts"
import { Callers } from "../../platform/http/Caller.ts"
import { deviceOf } from "../auth/UserAgents.ts"
import { auditEvents } from "./tables.ts"

/**
 * Where a change came from: the client's address, and what it was.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Client {
  readonly address: string
  readonly from: string
}

/**
 * The browser making the current request, as the log names it: its address and "Chrome on Mac".
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const requestClient = Effect.gen(function*() {
  const request = yield* HttpServerRequest.HttpServerRequest
  const callers = yield* Callers
  return { address: callers.claimed(request).address, from: deviceOf(request.headers["user-agent"]) } satisfies Client
})

/**
 * A page of the log, newest first; `next` is the cursor of the following page, or `null` on the last.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface AuditPage {
  readonly items: ReadonlyArray<AuditEvent>
  readonly next: string | null
}

/**
 * Each user's security log.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class AuditLog extends Context.Service<AuditLog, {
  /** Writes an entry in `executor`, the transaction of the change it records. */
  readonly record: (executor: Executor, entry: {
    readonly userId: UserId
    readonly kind: AuditEventKind
    readonly summary: string
    readonly client: Client
  }) => Effect.Effect<void>
  /** The user's entries, newest first, `size` at a time, after the cursor `after`. */
  readonly list: (
    userId: UserId,
    page: { readonly size: number; readonly after?: string | undefined }
  ) => Effect.Effect<AuditPage>
}>()("@envoyos/tide-server/AuditLog") {
  static readonly layer = Layer.effect(
    AuditLog,
    Effect.gen(function*() {
      const db = yield* Database
      const salt = Redacted.value((yield* AppConfig).auditIpSalt)
      const ipHash = (address: string) => createHash("sha256").update(`${salt}:${address}`).digest("hex").slice(0, 32)

      const record = Effect.fn("AuditLog.record")(function*(executor: Executor, entry: {
        readonly userId: UserId
        readonly kind: AuditEventKind
        readonly summary: string
        readonly client: Client
      }) {
        yield* executor.insert(auditEvents).values({
          userId: entry.userId as `user_${string}`,
          id: typeid("audit").toString() as `audit_${string}`,
          kind: entry.kind,
          summary: entry.summary,
          from: entry.client.from,
          ipHash: ipHash(entry.client.address),
          at: yield* DateTime.now
        })
      }, Effect.orDie)

      // TypeIDs sort by creation time, so the id is the cursor.
      const list = Effect.fn("AuditLog.list")(function*(
        userId: UserId,
        page: { readonly size: number; readonly after?: string | undefined }
      ) {
        const rows = yield* db.select().from(auditEvents).where(and(
          eq(auditEvents.userId, userId as `user_${string}`),
          page.after?.startsWith("audit_") === true ? lt(auditEvents.id, page.after as `audit_${string}`) : undefined
        )).orderBy(desc(auditEvents.id)).limit(page.size + 1)
        const items = rows.slice(0, page.size).map((row) =>
          new AuditEvent({
            id: row.id as AuditEventId,
            kind: row.kind,
            summary: row.summary,
            from: row.from,
            at: row.at
          })
        )
        return { items, next: rows.length > page.size ? items[items.length - 1]!.id : null }
      }, Effect.orDie)

      return AuditLog.of({ record, list })
    })
  )
}
