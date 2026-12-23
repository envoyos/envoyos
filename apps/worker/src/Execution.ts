/**
 * Streams approved image assignments while renewing their individual leases.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Ack, Assignment, leaseMs, Status } from "@envoyos/api/Machines"
import { Clock, Effect, Schedule, Semaphore, Stream } from "effect"
import { HttpClient } from "effect/http"
import { createHash } from "node:crypto"

import { WorkerConfig } from "./config/WorkerConfig.ts"
import type { Send } from "./Pairing.ts"
import { WorkerError } from "./Transport.ts"

type Work = NonNullable<typeof Assignment.Type>

const checksum = Effect.fnUntraced(function*(work: Work, send: Send, claimed: number) {
  const url = URL.parse(work.url)
  if (!url || url.protocol !== "https:") return yield* new WorkerError({ reason: "InvalidImage" })

  const hash = createHash("sha256")
  let bytes = 0
  const lease = { run: work.run, generation: work.generation }

  // The lease runs from the claim request. Only an acknowledged update extends it, so a missed one is retried.
  let confirmed = claimed
  const renew = Effect.gen(function*() {
    const left = confirmed + leaseMs - (yield* Clock.currentTimeMillis)
    if (left <= 0) return yield* new WorkerError({ reason: "LeaseLost" })

    yield* Effect.gen(function*() {
      yield* Effect.sleep("15 seconds")

      const sent = yield* Clock.currentTimeMillis
      const percent = Math.min(99, Math.floor(bytes * 100 / Math.max(1, work.bytes)))
      yield* send("progress", { ...lease, percent }, Ack)

      confirmed = sent
    }).pipe(
      Effect.catchIf(
        (error) => error.reason === "Unavailable",
        () => Effect.logWarning("worker progress unavailable")
      ),
      Effect.timeout(left),
      Effect.catchTag("TimeoutError", () => Effect.fail(new WorkerError({ reason: "LeaseLost" })))
    )
  }).pipe(Effect.forever)

  const download = Effect.gen(function*() {
    const response = yield* HttpClient.get(url)
    if (response.status !== 200) return yield* new WorkerError({ reason: "InvalidImage" })

    yield* Stream.runForEach(response.stream, (chunk) => Effect.gen(function*() {
      bytes += chunk.length
      if (bytes > work.bytes) return yield* new WorkerError({ reason: "InvalidImage" })

      hash.update(chunk)
    }))
    if (bytes !== work.bytes) return yield* new WorkerError({ reason: "InvalidImage" })

    return hash.digest("hex")
  }).pipe(Effect.timeout("30 minutes"))

  const result = yield* Effect.raceFirst(download, renew).pipe(Effect.result)
  if (result._tag === "Failure") {
    // The server refuses updates for a lost lease, so only report failures it can still record.
    const error = result.failure
    if (error instanceof WorkerError && (error.reason === "LeaseLost" || error.reason === "Unauthorized")) {
      return yield* error
    }

    return yield* send("fail", lease, Ack)
  }

  return yield* send("complete", { ...lease, sha256: result.success }, Ack)
})

// A brief outage, such as a server restart, must not stop attempts that still hold their leases.
const outage = {
  while: (error: WorkerError) => error.reason === "Unavailable",
  schedule: Schedule.min([Schedule.exponential("1 second"), Schedule.spaced("30 seconds")])
}

/**
 * Advertises local capacity and runs at most `WORKER_CAPACITY` attempts at once. A claim or heartbeat that finds the
 * server unavailable retries with a backoff of up to 30 seconds, and active work goes on meanwhile. A refusal, a
 * revoked credential or a denied machine stops active work.
 *
 * @stability unstable
 * @category execution
 * @since 0.0.1
 */
export const start = Effect.fnUntraced(function*(send: Send) {
  const slots = (yield* WorkerConfig).capacity
  const heartbeat = send("heartbeat", { capacity: slots }, Status)
  const worker = yield* heartbeat

  yield* Effect.logInfo("worker connected").pipe(Effect.annotateLogs({ machine: worker.id, capacity: worker.capacity }))

  const pulse = Effect.sleep("15 seconds").pipe(Effect.andThen(Effect.retry(heartbeat, outage)), Effect.forever)

  // Claim only with a free local slot, so a server that hands out more work cannot overrun `WORKER_CAPACITY`.
  const free = yield* Semaphore.make(slots)
  const claim = Effect.gen(function*() {
    yield* free.take(1)

    const claimed = yield* Clock.currentTimeMillis
    const work = yield* send("claim", {}, Assignment).pipe(Effect.retry(outage), Effect.onError(() => free.release(1)))
    if (!work) {
      yield* free.release(1)
      return yield* Effect.sleep("5 seconds")
    }

    yield* checksum(work, send, claimed).pipe(
      Effect.tap(() => Effect.logInfo("worker attempt acknowledged")),
      Effect.catch((error) => Effect.logWarning("worker attempt unconfirmed", error.reason)),
      Effect.annotateLogs({ run: work.run, generation: work.generation }),
      Effect.ensuring(free.release(1)),
      Effect.forkScoped
    )
  }).pipe(Effect.forever)

  return yield* Effect.raceFirst(pulse, claim)
}, Effect.scoped)
