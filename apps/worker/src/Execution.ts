/**
 * Streams approved image assignments while renewing their individual leases.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Ack, Assignment, Status } from "@envoyos/api/Machines"
import { Config, Effect, Schema, Stream } from "effect"
import { HttpClient } from "effect/http"
import { createHash } from "node:crypto"

import type { Send } from "./Pairing.ts"
import { WorkerError } from "./Transport.ts"

type Work = NonNullable<typeof Assignment.Type>

const checksum = Effect.fnUntraced(function*(work: Work, send: Send) {
  const url = URL.parse(work.url)
  if (!url || url.protocol !== "https:") return yield* new WorkerError({ reason: "InvalidImage" })
  const hash = createHash("sha256")
  let bytes = 0
  const lease = { run: work.run, generation: work.generation }

  const renew = Effect.gen(function*() {
    yield* Effect.sleep("15 seconds")
    const percent = Math.min(99, Math.floor(bytes * 100 / Math.max(1, work.bytes)))
    yield* send("progress", { ...lease, percent }, Ack)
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
  if (result._tag === "Failure") return yield* send("fail", lease, Ack)
  return yield* send("complete", { ...lease, sha256: result.success }, Ack)
})

const capacity = Config.schema(
  Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 8 })),
  "ENVOYOS_WORKER_CAPACITY"
).pipe(Config.withDefault(1))

/**
 * Advertises local capacity and stops active work if the control connection fails.
 *
 * @stability unstable
 * @category execution
 * @since 0.0.1
 */
export const start = Effect.fnUntraced(function*(send: Send) {
  const slots = yield* capacity
  const heartbeat = send("heartbeat", { capacity: slots }, Status)
  const worker = yield* heartbeat
  yield* Effect.logInfo("worker connected").pipe(Effect.annotateLogs({ machine: worker.id, capacity: worker.capacity }))

  const pulse = Effect.sleep("15 seconds").pipe(Effect.andThen(heartbeat), Effect.forever)
  const claim = Effect.gen(function*() {
    const work = yield* send("claim", {}, Assignment)
    if (!work) return yield* Effect.sleep("5 seconds")

    yield* checksum(work, send).pipe(
      Effect.tap(() => Effect.logInfo("worker attempt acknowledged")),
      Effect.catch((error) => Effect.logWarning("worker attempt unconfirmed", error.reason)),
      Effect.annotateLogs({ run: work.run, generation: work.generation }),
      Effect.forkScoped
    )
  }).pipe(Effect.forever)

  return yield* Effect.raceFirst(pulse, claim)
}, Effect.scoped)
