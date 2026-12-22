import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { outbox } from "@envoyos/events/Schema"
import { deviceAccess } from "@envoyos/identity/access/Devices"
import { DeviceId, ObjectId } from "@envoyos/sdk/Identifiers"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { blobs, objects } from "@envoyos/storage/uploads/Schema"
import { expectFailure } from "@envoyos/testing/Failures"
import * as Machines from "@envoyos/workflows/Machines"
import { cancel, inspect, submit } from "@envoyos/workflows/Runs"
import { runs } from "@envoyos/workflows/Schema"
import { and, eq } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"
import { TestClock } from "effect/testing"
import { createHash, randomUUID } from "node:crypto"

import { authorize } from "../../src/modules/fixtures/Authority.ts"
import { freshOwner } from "../fixtures/Owner.ts"
import { asRequest } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"

const paired = Schema.decodeUnknownEffect(
  Schema.Struct({ id: DeviceId, code: Schema.String, poll: Schema.String })
)

const issued = Schema.decodeUnknownEffect(Schema.Struct({ token: Schema.String }))

const sha256 = createHash("sha256").update("image").digest("hex")

// Seeds a fresh owner with one stored image and two paired workers, `mac` and `pc`, that have no capabilities yet.
const machines = Effect.gen(function*() {
  const db = yield* Database
  const storage = yield* StorageProvider
  const { id, actor } = yield* freshOwner
  const objectId = ObjectId.make(randomUUID())
  const content = { app: "alpha", owner: id, bytes: 5, sha256, createdAt: 0 }

  // Checksum concurrency and lease expiry count runs of every owner, so each case starts with none.
  yield* db.delete(runs)

  yield* storage.put("primary", objectId, new TextEncoder().encode("image"))
  yield* db.insert(blobs).values({ ...content, id: objectId, location: "primary", key: objectId })
  yield* db.insert(objects).values({
    ...content,
    id: objectId,
    name: "test.png",
    mediaType: "image/png",
    rootId: objectId,
    version: 1,
    blobId: objectId
  })

  const command = Effect.fnUntraced(function*<A, E, R>(work: () => Effect.Effect<A, E, R>) {
    const now = yield* Clock.currentTimeMillis

    return yield* db.transaction((tx) =>
      work().pipe(asRequest({
        tx,
        now,
        apps: ["alpha", "beta"],
        actor,
        traceId: randomUUID(),
        origin: "https://api.os.localhost"
      }))
    )
  })

  const pair = Effect.fnUntraced(function*(label: string) {
    const request = yield* command(() =>
      deviceAccess("pair", {
        app: "alpha",
        kind: "worker",
        label,
        actions: ["execute"]
      })
    ).pipe(Effect.flatMap(paired))

    yield* command(() => deviceAccess("approve", request))
    const { token } = yield* command(() => deviceAccess("poll", request)).pipe(Effect.flatMap(issued))

    return { id: request.id, token }
  })

  const first = yield* pair("mac")
  const second = yield* pair("pc")

  const enqueue = (key: string) => submit({ owner: id, app: "alpha", job: "image.checksum", input: { objectId }, key })

  return { db, owner: id, objectId, command, first, second, enqueue }
})

// Lets both workers run one checksum at a time and leases a queued run to `mac` at generation 1.
const claimed = Effect.gen(function*() {
  const context = yield* machines
  const { command, first, second, enqueue } = context

  yield* command(() => Machines.configure(first.id, ["image.checksum"], 1))
  yield* command(() => Machines.configure(second.id, ["image.checksum"], 1))
  const run = yield* enqueue("primary")
  yield* command(() => Machines.heartbeat(first.token, 1))
  const lease = yield* command(() => Machines.claim(first.token))

  return { ...context, run, lease }
})

// Lets `mac` miss its heartbeat until the lease expires, then leases the run to `pc` at generation 2.
const takenOver = Effect.gen(function*() {
  const context = yield* claimed
  const { command, second } = context

  yield* TestClock.adjust("46 seconds")
  yield* Machines.expire
  yield* command(() => Machines.heartbeat(second.token, 1))
  const takeover = yield* command(() => Machines.claim(second.token))

  return { ...context, takeover }
})

const inWorkspace = Effect.fnUntraced(function*<A, E, R>(test: Effect.Effect<A, E, R>) {
  const { runtime } = yield* Postgres

  return yield* test.pipe(Effect.provide(runtime))
})

layer(Postgres.storage, { timeout: "90 seconds" })("Machines", (it) => {
  it.effect("gives a worker without capabilities no run and no object access", () =>
    inWorkspace(Effect.gen(function*() {
      const { command, first, objectId, enqueue } = yield* machines

      yield* enqueue("primary")
      yield* command(() => Machines.heartbeat(first.token, 2))

      assert.isNull(yield* command(() => Machines.claim(first.token)))
      yield* command(() => authorize(first.token, "alpha", "read", objectId)).pipe(
        expectFailure({ _tag: "Forbidden" })
      )
    })))

  it.effect("leases a queued run to a configured worker and lists the attempt only on that worker", () =>
    inWorkspace(Effect.gen(function*() {
      const { command, first, second, run, lease } = yield* claimed

      assert.include(lease, { run: run.id, generation: 1 })
      assert.include((yield* command(() => Machines.inspect(first.id))).attempts[0], { run: run.id, active: true })
      assert.isEmpty((yield* command(() => Machines.inspect(second.id))).attempts)
    })))

  it.effect("reports an unknown machine as missing", () =>
    inWorkspace(Effect.gen(function*() {
      const { command } = yield* machines

      yield* command(() => Machines.inspect(DeviceId.make(randomUUID()))).pipe(
        expectFailure({ _tag: "Missing" })
      )
    })))

  it.effect("leases no run beyond the worker's capacity", () =>
    inWorkspace(Effect.gen(function*() {
      const { command, first, enqueue } = yield* claimed

      yield* enqueue("secondary")

      assert.isNull(yield* command(() => Machines.claim(first.token)))
    })))

  it.effect("marks an attempt inactive once its lease passes without a heartbeat", () =>
    inWorkspace(Effect.gen(function*() {
      const { command, first } = yield* claimed

      yield* TestClock.adjust("46 seconds")

      assert.isFalse((yield* command(() => Machines.inspect(first.id))).attempts[0].active)
    })))

  it.effect("requeues an expired lease and leases it to another worker at the next generation", () =>
    inWorkspace(Effect.gen(function*() {
      const { command, second, run } = yield* claimed

      yield* TestClock.adjust("46 seconds")
      yield* Machines.expire
      yield* Machines.expire
      assert.strictEqual((yield* inspect(run.id)).run.status, "waiting_capacity")

      yield* command(() => Machines.heartbeat(second.token, 1))
      assert.include(yield* command(() => Machines.claim(second.token)), { run: run.id, generation: 2 })
    })))

  it.effect("refuses a completion from the worker whose lease expired", () =>
    inWorkspace(Effect.gen(function*() {
      const { command, first, run } = yield* takenOver

      yield* command(() => Machines.heartbeat(first.token, 1))

      yield* command(() => Machines.complete(first.token, { run: run.id, generation: 1, sha256 })).pipe(
        expectFailure({ _tag: "Unauthorized" })
      )
    })))

  it.effect("lets a draining worker complete its lease and records both attempts", () =>
    inWorkspace(Effect.gen(function*() {
      const { command, second, run } = yield* takenOver

      yield* command(() => Machines.drain(second.id, true))
      yield* command(() => Machines.complete(second.token, { run: run.id, generation: 2, sha256 }))

      const result = yield* inspect(run.id)
      assert.deepStrictEqual(result.run.output, { sha256 })
      assert.deepStrictEqual(result.attempts.map((attempt) => attempt.outcome), ["expired", "completed"])
    })))

  it.effect("leases no new run to a draining worker", () =>
    inWorkspace(Effect.gen(function*() {
      const { command, second, enqueue } = yield* machines

      yield* command(() => Machines.configure(second.id, ["image.checksum"], 1))
      yield* command(() => Machines.heartbeat(second.token, 1))
      yield* command(() => Machines.drain(second.id, true))
      yield* enqueue("primary")

      assert.isNull(yield* command(() => Machines.claim(second.token)))
    })))

  it.effect("keeps a cancelled run cancelled when its worker reports a failure", () =>
    inWorkspace(Effect.gen(function*() {
      const { command, first, owner, run } = yield* claimed

      yield* cancel(run.id, owner)
      yield* command(() => Machines.fail(first.token, { run: run.id, generation: 1 }))

      assert.strictEqual((yield* inspect(run.id)).run.status, "cancelled")
    })))

  it.effect("publishes each machine lifecycle change in order", () =>
    inWorkspace(Effect.gen(function*() {
      const { db, command, first } = yield* machines

      yield* command(() => Machines.heartbeat(first.token, 2))
      yield* TestClock.adjust("46 seconds")
      yield* Machines.expire
      yield* command(() => Machines.heartbeat(first.token, 1))
      yield* command(() => Machines.revoke(first.id))

      const changes = yield* db.select({ name: outbox.name }).from(outbox)
        .where(and(eq(outbox.resourceId, first.id), eq(outbox.resource, "machine"))).orderBy(outbox.revision)
      assert.deepStrictEqual(changes.map((change) => change.name), [
        "machine.paired",
        "machine.online",
        "machine.offline",
        "machine.online",
        "machine.revoked"
      ])
    })))

  it.effect("rejects a revoked machine's credential", () =>
    inWorkspace(Effect.gen(function*() {
      const { command, first } = yield* machines

      yield* command(() => Machines.revoke(first.id))

      yield* command(() => Machines.claim(first.token)).pipe(expectFailure({ _tag: "Unauthorized" }))
    })))
})
