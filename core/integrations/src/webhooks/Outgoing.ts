/**
 * Durable fan-out with stable delivery identities, signing and independent retry decisions.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import * as Scheduler from "@envoyos/database/Scheduler"
import type { Envelope } from "@envoyos/events/Events"
import { provideRequest } from "@envoyos/identity/Contract"
import { Credentials } from "@envoyos/identity/Credentials"
import { and, arrayContains, eq, inArray, isNotNull, lte, min, sql } from "drizzle-orm"
import { Clock, Effect, Metric, Random } from "effect"

import { authorized } from "../Policy.ts"
import { attempts, deliveries, endpoints } from "./Schema.ts"
import { sign, signingSecret } from "./Signature.ts"
import { destination, type Dispatch, type Response, send } from "./Transport.ts"

/**
 * Fan out only scoped references to approved destinations in the subscriber receipt transaction.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const enqueue = Effect.fn("Webhooks.enqueue")(function*(tx: Transaction, event: Envelope) {
  const targets = yield* tx.select({ id: endpoints.id }).from(endpoints).where(
    and(
      eq(endpoints.enabled, true),
      eq(endpoints.app, event.app),
      isNotNull(endpoints.destination),
      arrayContains(endpoints.events, [event.name]),
      lte(endpoints.since, event.occurred)
    )
  )

  if (!targets.length) return

  const { id, app, name, version, resource, resourceId, revision, occurred } = event
  const body = JSON.stringify({ type: name, data: { id, app, version, resource, resourceId, revision, occurred } })
  const now = yield* Clock.currentTimeMillis

  yield* tx.insert(deliveries).values(
    targets.map((target) => ({ event: id, endpoint: target.id, body, created: now, due: now }))
  ).onConflictDoNothing()
})

const claim = Effect.fnUntraced(function*(concurrency: number) {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const rows = yield* tx.select({ delivery: deliveries, endpoint: endpoints }).from(deliveries).innerJoin(
      endpoints,
      eq(endpoints.id, deliveries.endpoint)
    )
      .where(
        and(
          eq(endpoints.enabled, true),
          inArray(deliveries.state, ["pending", "retry", "sending"]),
          lte(deliveries.due, now)
        )
      )
      .orderBy(deliveries.due, deliveries.id).limit(concurrency).for("update", { of: deliveries, skipLocked: true })

    const batch = []

    for (const { delivery, endpoint } of rows) {
      const { id } = delivery

      if (delivery.state === "sending") {
        yield* tx.update(deliveries).set({ state: "unknown" }).where(eq(deliveries.id, id))
        yield* tx.update(attempts).set({ outcome: "unknown", reason: "ExpiredLease" }).where(
          and(eq(attempts.delivery, id), eq(attempts.generation, delivery.generation))
        )

        continue
      }

      const generation = delivery.generation + 1

      yield* tx.update(deliveries).set({ generation, state: "sending", due: now + 30000 }).where(eq(deliveries.id, id))
      yield* tx.insert(attempts).values({
        delivery: id,
        generation,
        version: endpoint.version,
        started: now,
        outcome: "sending"
      })

      batch.push({ ...delivery, generation, started: now, version: endpoint.version })
    }

    return batch
  }))
})

type Claim = Effect.Success<ReturnType<typeof claim>>[number]

const prepare = Effect.fnUntraced(function*(job: Claim, apps: ReadonlyArray<string>) {
  const db = yield* Database
  const vault = yield* Credentials

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const [endpoint] = yield* tx.select().from(endpoints).where(
      and(eq(endpoints.id, job.endpoint), eq(endpoints.enabled, true), eq(endpoints.version, job.version))
    ).for("share")

    // Read the time after the lock, because waiting for it is how a claim goes stale.
    const now = yield* Clock.currentTimeMillis

    if (now - job.started >= 15000) return "Stale"
    if (!endpoint?.destination || !endpoint.app) return
    if (endpoint.app !== "system" && !(yield* authorized(tx, endpoint.app, apps))) return

    const url = yield* destination(endpoint.destination)

    if (!url) return

    const body = Buffer.from(job.body)
    const timestamp = String(Math.floor(now / 1000))

    const signature = yield* vault.use(
      endpoint.credential,
      "webhooks",
      endpoint.id,
      (key) => signingSecret(key).pipe(Effect.map((secret) => sign({ id: job.id, timestamp, body }, secret)))
    ).pipe(
      provideRequest(
        tx,
        { id: endpoint.owner, kind: "owner", fresh: false },
        { now, apps: [], origin: "webhooks", traceId: job.id }
      )
    )

    return {
      url,
      body,
      headers: {
        "webhook-id": job.id,
        "webhook-timestamp": timestamp,
        "webhook-signature": signature,
        "webhook-key-version": String(endpoint.version)
      }
    }
  }))
})

// About 16 hours in total, after Standard Webhooks. The tenth failure is final.
const retryDelays = [5_000, 30_000, 120_000, 600_000, 1_800_000, 3_600_000, 7_200_000, 14_400_000, 28_800_000]

// `Retry-After` in seconds or as an HTTP date. It can raise the delay up to the longest scheduled one.
function requestedDelay(retryAfter: string | undefined, now: number) {
  if (!retryAfter) return 0

  const at = /^\d+$/.test(retryAfter) ? now + Number(retryAfter) * 1000 : Date.parse(retryAfter)

  if (!Number.isSafeInteger(at) || at <= now) return 0

  return Math.min(at - now, retryDelays[retryDelays.length - 1])
}

function disposition(response: Response | undefined) {
  if (!response) return "failed"

  if ("failure" in response) {
    if (response.failure === "DNS" || response.failure === "Connect") return "retry"
    if (response.failure === "AddressRejected") return "failed"

    return "unknown"
  }

  if (response.status >= 200 && response.status < 300) return "accepted"
  if (response.status === 429 || response.status >= 500) return "retry"

  return response.status === 408 ? "unknown" : "failed"
}

const requeue = Effect.fnUntraced(function*(job: Claim) {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  const { id, generation } = job

  yield* db.transaction((tx) => Effect.gen(function*() {
    const changed = yield* tx.update(deliveries).set({ state: "retry", due: now }).where(
      and(eq(deliveries.id, id), eq(deliveries.state, "sending"), eq(deliveries.generation, generation))
    ).returning({ id: deliveries.id })

    if (!changed.length) return

    yield* tx.update(attempts).set({ outcome: "retry", reason: "Stale" }).where(
      and(eq(attempts.delivery, id), eq(attempts.generation, generation))
    )
  }))
})

const complete = Effect.fnUntraced(function*(job: Claim, response: Response | undefined) {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  const { id, generation } = job

  const status = response && "status" in response ? response.status : null
  const reason = response ? ("failure" in response ? response.failure : null) : "ConfigurationChanged"
  const result = disposition(response)
  const failures = job.failures + Number(result === "retry")
  const state = failures > retryDelays.length && result === "retry" ? "failed" : result

  const retryAfter = response && "retryAfter" in response ? response.retryAfter : undefined
  const backoff = state === "retry" ? retryDelays[failures - 1] * (yield* Random.nextBetween(1, 1.1)) : 0
  const due = state === "retry" ? now + Math.floor(Math.max(backoff, requestedDelay(retryAfter, now))) : now

  yield* db.transaction((tx) => Effect.gen(function*() {
    const changed = yield* tx.update(deliveries).set({ state, failures, due }).where(
      and(eq(deliveries.id, id), eq(deliveries.state, "sending"), eq(deliveries.generation, generation))
    ).returning({ id: deliveries.id })

    if (!changed.length) return

    const elapsed = Math.max(0, now - job.started)

    yield* tx.update(attempts).set({ outcome: state, status, elapsed, reason }).where(
      and(eq(attempts.delivery, id), eq(attempts.generation, generation))
    )

    yield* Metric.update(Metric.gauge("platform_webhook_last_ms"), elapsed)
    yield* Metric.update(Metric.counter("platform_webhook_attempts"), 1)
  }))
})

/**
 * Claims a bounded batch and records results outside network calls. Failed connections never share a transaction.
 * A retryable failure waits from 5 seconds up to 8 hours. After the tenth attempt the delivery is `failed`, and the
 * owner can retry it.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const deliver = Effect.fn("Webhooks.deliver")(
  function*(transport: (request: Dispatch) => Effect.Effect<Response>, apps: ReadonlyArray<string>, concurrency = 4) {
    const batch = yield* claim(concurrency)

    yield* Effect.forEach(batch, (job) => Effect.gen(function*() {
      const request = yield* prepare(job, apps).pipe(Effect.catchTags({
        VaultError: () => Effect.succeed(undefined),
        Unauthorized: () => Effect.succeed(undefined),
        WebhookError: () => Effect.succeed(undefined)
      }))

      // Nothing was sent, so a stale claim is not a failed attempt.
      if (request === "Stale") return yield* requeue(job)

      const result = request ? yield* transport(request) : undefined

      yield* complete(job, result)
    }), { concurrency, discard: true })

    if (batch.length === concurrency) return Scheduler.Outcome.Worked()

    const db = yield* Database
    const [next] = yield* db.select({ due: min(deliveries.due) }).from(deliveries)
      .innerJoin(endpoints, eq(endpoints.id, deliveries.endpoint))
      .where(and(eq(endpoints.enabled, true), sql`${deliveries.state} in ('pending', 'retry', 'sending')`))

    return Scheduler.idleUntil(next.due)
  }
)

/**
 * Executes one scheduler pass with DNS pinning and bounded HTTPS requests.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const tick = (apps: ReadonlyArray<string>, concurrency?: number) => deliver(send, apps, concurrency)
