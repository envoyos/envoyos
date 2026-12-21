/**
 * Scheduled read-only synchronization with encrypted page checkpoints and generation fencing.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import * as Scheduler from "@envoyos/database/Scheduler"
import { publish } from "@envoyos/events/Outbox"
import { audit } from "@envoyos/identity/Contract"
import { Credentials } from "@envoyos/identity/Credentials"
import type { schedule } from "@envoyos/protocol/Integrations"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { and, eq, inArray, lte, min, sql } from "drizzle-orm"
import { Clock, Effect, Redacted, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { authority, fresh, type Principal, reject } from "./Authority.ts"
import { resolve } from "./Bindings.ts"
import { invoke } from "./executions/Invoke.ts"
import { authorized, background, permittedInput } from "./Policy.ts"
import { bindings, syncs } from "./Schema.ts"

type Sync = typeof syncs.$inferSelect

const summary = ({ input: _, cursor: __, result: ___, ...rest }: Sync) => rest

const checkpoint = Schema.fromJsonString(
  Schema.Struct({ cursor: Schema.NullOr(Schema.String), pages: Schema.Array(Schema.Json) })
)

/**
 * Starts a read subscription. Reconfiguring a subscription invalidates a previous worker's lease.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const create = Effect.fn("Sync.create")(
  function*(principal: Principal, app: string, request: typeof schedule.Type) {
    yield* fresh(principal)

    const db = yield* Database
    const credentials = yield* Credentials

    return yield* db.transaction((tx) => Effect.gen(function*() {
      const now = yield* Clock.currentTimeMillis
      const asPrincipal = authority(tx, principal, now)
      const { binding, operation } = yield* resolve(
        tx,
        principal,
        app,
        request.binding,
        request.revision,
        request.operation
      )

      yield* background(tx, binding)

      if (operation.risk !== "read") return yield* reject("Denied")

      const payload = yield* permittedInput(operation, binding.policy, request.input)

      // A row lock cannot serialize two creators before the subscription exists.
      const slot = JSON.stringify(["sync", request.binding, request.revision, operation.name])
      yield* tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${slot},0))`)

      const [previous] = yield* tx.select().from(syncs).where(
        and(
          eq(syncs.binding, request.binding),
          eq(syncs.revision, request.revision),
          eq(syncs.operation, operation.name)
        )
      ).for("update")

      const id = previous?.id ?? randomUUID()

      const store = Effect.fnUntraced(function*(field: "input" | "cursor" | "result", value: unknown) {
        const reference = previous?.[field]
        const purpose = id + ":" + field
        const encoded = Redacted.make(JSON.stringify(value))

        if (!reference) return yield* asPrincipal(credentials.store("sync", purpose, encoded))

        yield* asPrincipal(credentials.replace(reference, "sync", purpose, encoded))

        return reference
      })

      const values = {
        input: yield* store("input", payload),
        cursor: yield* store("cursor", { cursor: null, pages: [] }),
        result: yield* store("result", []),
        state: "ready",
        interval: request.interval,
        due: now,
        generation: (previous?.generation ?? 0) + 1,
        pages: 0,
        lastSuccess: null,
        reason: null,
        failures: 0
      } satisfies Partial<typeof syncs.$inferInsert>

      const [row] = previous
        ? yield* tx.update(syncs).set(values).where(eq(syncs.id, id)).returning()
        : yield* tx.insert(syncs).values({
          ...values,
          id,
          owner: principal.owner,
          binding: request.binding,
          operation: operation.name,
          revision: request.revision
        }).returning()

      return summary(row)
    }))
  }
)

/**
 * Lists progress without returning the remote cursor or encrypted input.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const list = Effect.fn("Sync.list")(function*(owner: OwnerId) {
  const db = yield* Database
  const rows = yield* db.select().from(syncs).where(eq(syncs.owner, owner))

  return rows.map(summary)
})

/**
 * Requests an immediate refresh or stops a subscription, fencing work already in progress. Requires a recent owner
 * verification and records an audit entry.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const change = Effect.fn("Sync.change")(
  function*(principal: Principal, id: string, action: "refresh" | "pause") {
    yield* fresh(principal)

    const db = yield* Database

    return yield* db.transaction((tx) => Effect.gen(function*() {
      const now = yield* Clock.currentTimeMillis
      const asPrincipal = authority(tx, principal, now)
      const [row] = yield* tx.update(syncs).set({
        state: action === "pause" ? "paused" : "ready",
        due: now,
        generation: sql`${syncs.generation}+1`
      }).where(and(eq(syncs.owner, principal.owner), eq(syncs.id, id))).returning()

      if (!row) return yield* reject("Missing")

      yield* asPrincipal(audit("sync." + action, id))

      return summary(row)
    }))
  }
)

/**
 * Rechecks live permissions before returning the last complete snapshot to its app.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const snapshot = Effect.fn("Sync.snapshot")(function*(principal: Principal, app: string, id: string) {
  const db = yield* Database
  const credentials = yield* Credentials

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const [row] = yield* tx.select().from(syncs).where(and(eq(syncs.owner, principal.owner), eq(syncs.id, id)))

    if (!row?.result) return yield* reject("Missing")

    yield* resolve(tx, principal, app, row.binding, row.revision, row.operation)

    return yield* authority(tx, principal, yield* Clock.currentTimeMillis)(
      credentials.use(
        row.result,
        "sync",
        id + ":result",
        (raw) => Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Array(Schema.Json)))(Redacted.value(raw))
      )
    )
  }))
})

const page = Effect.fn("Sync.page")(function*(row: Sync, apps: ReadonlyArray<string>) {
  const db = yield* Database
  const credentials = yield* Credentials
  const { app, input, progress, principal } = yield* db.transaction((tx) => Effect.gen(function*() {
    const [binding] = yield* tx.select().from(bindings).where(eq(bindings.id, row.binding))

    if (!binding || !row.cursor) return yield* reject("Missing")

    if (!(yield* authorized(tx, binding.app, apps, "connections.execute"))) return yield* reject("Denied")

    const principal = { owner: row.owner, apps: [binding.app], trace: randomUUID(), fresh: false }
    yield* resolve(tx, principal, binding.app, row.binding, row.revision, row.operation)

    const now = yield* Clock.currentTimeMillis
    const asPrincipal = authority(tx, principal, now)
    const input = yield* asPrincipal(
      credentials.use(
        row.input,
        "sync",
        row.id + ":input",
        (raw) => Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.JsonObject))(Redacted.value(raw))
      )
    )
    const progress = yield* asPrincipal(
      credentials.use(
        row.cursor,
        "sync",
        row.id + ":cursor",
        (raw) => Schema.decodeUnknownEffect(checkpoint)(Redacted.value(raw))
      )
    )

    return { app: binding.app, input, progress, principal }
  }))

  const response = yield* invoke(principal, app, {
    binding: row.binding,
    revision: row.revision,
    operation: row.operation,
    input,
    key: row.id + "." + row.generation,
    ...progress.cursor ? { cursor: progress.cursor } : {}
  }, "sync")

  if (response.receipt.state !== "completed") return yield* reject("Unavailable")

  const pages = [...progress.pages, response.data]
  const snapshot = JSON.stringify(pages)

  if (response.next && response.next === progress.cursor) return yield* reject("Invalid")

  if (pages.length > 100 || Buffer.byteLength(snapshot) > 8388608) {
    yield* db.update(syncs).set({ state: "blocked", reason: "TooLarge", failures: 0 }).where(
      and(eq(syncs.id, row.id), eq(syncs.generation, row.generation))
    )

    return
  }

  if (!row.cursor || !row.result) return yield* reject("Missing")

  // A snapshot can reach 8 MiB, so encrypt it before the write locks the subscription and its vault rows.
  const sealed = (id: string, field: "cursor" | "result", value: string) =>
    credentials.seal({ id, owner: row.owner, service: "sync", purpose: row.id + ":" + field }, Redacted.make(value))
  const cursor = yield* sealed(
    row.cursor,
    "cursor",
    JSON.stringify({ cursor: response.next, pages: response.next ? pages : [] })
  )
  const result = response.next ? undefined : yield* sealed(row.result, "result", snapshot)

  yield* db.transaction((tx) => Effect.gen(function*() {
    const now = yield* Clock.currentTimeMillis
    const asPrincipal = authority(tx, principal, now)
    const [current] = yield* tx.select().from(syncs).where(
      and(eq(syncs.id, row.id), eq(syncs.generation, row.generation))
    ).for("update")

    // A pause, refresh or reconfiguration while the page ran moved the generation, so this page is stale.
    if (current?.cursor !== row.cursor || current.result !== row.result) return yield* reject("Conflict")

    yield* resolve(tx, principal, app, row.binding, row.revision, row.operation)

    yield* asPrincipal(credentials.replaceSealed(cursor))
    if (result) yield* asPrincipal(credentials.replaceSealed(result))

    yield* tx.update(syncs).set({
      state: "ready",
      pages: pages.length,
      reason: null,
      failures: 0,
      due: now + (response.next ? 0 : row.interval),
      ...!response.next && { lastSuccess: now }
    }).where(eq(syncs.id, row.id))

    if (!response.next) yield* publish(tx, { name: "sync.updated", app, id: row.id, trace: principal.trace })
  }))
})

/**
 * Claims one page at a time and recovers expired workers from the last durable cursor. A failed page waits for the
 * interval, or 1 minute doubled per consecutive failure when that is longer, up to 6 hours. A snapshot over 100 pages
 * or 8 MiB blocks the subscription with reason `TooLarge`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const tick = Effect.fn("Sync.tick")(function*(apps: ReadonlyArray<string>, concurrency = 2) {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis

  const jobs = yield* db.transaction((tx) => Effect.gen(function*() {
    const rows = yield* tx.select().from(syncs).where(and(
      inArray(syncs.state, ["ready", "running"]),
      lte(syncs.due, now)
    )).orderBy(syncs.due).limit(concurrency * 2).for("update", { skipLocked: true })

    return yield* Effect.forEach(rows, (row) =>
      tx.update(syncs).set({
        state: "running",
        generation: row.generation + 1,
        due: now + 60000
      }).where(eq(syncs.id, row.id)).returning().pipe(Effect.map(([updated]) => updated)))
  }))

  yield* Effect.forEach(jobs, (row) =>
    page(row, apps).pipe(
      Effect.tapCause((cause) => Effect.logWarning("Sync page failed", cause)),
      Effect.catch((error) => {
        const blocked = error._tag === "IntegrationError" && error.reason !== "Unavailable" &&
          error.reason !== "Limited"
        const backoff = Math.min(21600000, Math.max(row.interval, 60000 * 2 ** row.failures))

        return db.update(syncs).set({
          state: blocked ? "blocked" : "ready",
          reason: blocked ? "ReviewBinding" : "Retry",
          failures: row.failures + 1,
          due: now + backoff
        }).where(and(eq(syncs.id, row.id), eq(syncs.generation, row.generation)))
      })
    ), { concurrency, discard: true })

  if (jobs.length === concurrency * 2) return Scheduler.Outcome.Worked()

  const [next] = yield* db.select({ due: min(syncs.due) }).from(syncs)
    .where(sql`${syncs.state} in ('ready', 'running')`)

  return Scheduler.idleUntil(next.due)
})
