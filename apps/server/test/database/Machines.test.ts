import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { outbox } from "@envoyos/events/Schema"
import { deviceAccess } from "@envoyos/identity/access/Devices"
import type { Call } from "@envoyos/identity/Contract"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { DeviceId, ObjectId, OwnerId } from "@envoyos/sdk/Identifiers"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { blobs, objects } from "@envoyos/storage/uploads/Schema"
import { expectFailure } from "@envoyos/testing/Failures"
import * as Machines from "@envoyos/workflows/Machines"
import { cancel, inspect, submit } from "@envoyos/workflows/Runs"
import { and, eq } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"
import { TestClock } from "effect/testing"
import { createHash, randomUUID } from "node:crypto"

import { authorize } from "../../src/modules/fixtures/Authority.ts"
import { Postgres } from "../setup/Postgres.ts"

const paired = Schema.decodeUnknownEffect(
  Schema.Struct({ id: DeviceId, code: Schema.String, poll: Schema.String })
)
const issued = Schema.decodeUnknownEffect(Schema.Struct({ token: Schema.String }))

layer(Postgres.storage, { timeout: "90 seconds" })("Machines", (it) => {
  it.effect(
    "fences a disconnected machine, limits capacity and rejects revoked credentials",
    () => Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const id = OwnerId.make(randomUUID())
      const objectId = ObjectId.make(randomUUID())
      const sha256 = createHash("sha256").update("image").digest("hex")
      const actor = { id, kind: "owner", fresh: true } as const
      const command = Effect.fnUntraced(function*<A, E, R>(work: (call: Call) => Effect.Effect<A, E, R>) {
        const db = yield* Database
        const now = yield* Clock.currentTimeMillis
        return yield* db.transaction((tx) =>
          work({
            tx,
            now,
            apps: ["alpha", "beta"],
            actor,
            traceId: randomUUID(),
            origin: "https://api.os.localhost"
          })
        )
      })

      const pair = Effect.fnUntraced(function*(label: string) {
        const request = yield* command((call) => deviceAccess(call, "pair", {
          app: "alpha",
          kind: "worker",
          label,
          actions: ["execute"]
        })).pipe(Effect.flatMap(paired))
        yield* command((call) => deviceAccess(call, "approve", request))
        const { token } = yield* command((call) => deviceAccess(call, "poll", request)).pipe(Effect.flatMap(issued))
        return { id: request.id, token }
      })

      yield* Effect.gen(function*() {
        const db = yield* Database
        const storage = yield* StorageProvider
        const content = { app: "alpha", owner: id, bytes: 5, sha256, createdAt: 0 }
        yield* db.insert(owner).values({ id })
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

        const first = yield* pair("mac")
        const second = yield* pair("pc")
        const enqueue = (key: string) =>
          submit({ owner: id, app: "alpha", job: "image.checksum", input: { objectId }, key })
        const run = yield* enqueue("primary")
        yield* command((call) => Machines.heartbeat(call, first.token, 2))
        assert.isNull(yield* command((call) => Machines.claim(call, first.token)))
        assert.strictEqual(
          (yield* Effect.flip(command((call) => authorize(call, first.token, "alpha", "read", objectId))))._tag,
          "Forbidden"
        )
        yield* command((call) => Machines.configure(call, first.id, ["image.checksum"], 1))
        yield* command((call) => Machines.configure(call, second.id, ["image.checksum"], 1))

        const lease = yield* command((call) => Machines.claim(call, first.token))
        assert.include(lease, { run: run.id, generation: 1 })

        const worker = yield* command((call) => Machines.inspect(call, first.id))
        assert.include(worker.attempts[0], { run: run.id, active: true })
        yield* command((call) => Machines.inspect(call, DeviceId.make(randomUUID()))).pipe(
          expectFailure({ _tag: "Missing" })
        )
        assert.isEmpty((yield* command((call) => Machines.inspect(call, second.id))).attempts)

        const next = yield* enqueue("secondary")
        assert.isNull(yield* command((call) => Machines.claim(call, first.token)))
        yield* cancel(next.id, id)
        yield* TestClock.adjust("46 seconds")
        assert.isFalse((yield* command((call) => Machines.inspect(call, first.id))).attempts[0].active)

        yield* Machines.expire
        yield* Machines.expire
        assert.strictEqual((yield* inspect(run.id)).run.status, "waiting_capacity")

        yield* command((call) => Machines.heartbeat(call, second.token, 1))
        const takeover = yield* command((call) => Machines.claim(call, second.token))
        assert.include(takeover, { run: run.id, generation: 2 })
        yield* command((call) => Machines.heartbeat(call, first.token, 1))
        const stale = command((call) => Machines.complete(call, first.token, { run: run.id, generation: 1, sha256 }))
        assert.strictEqual((yield* Effect.flip(stale))._tag, "Unauthorized")

        yield* command((call) => Machines.drain(call, second.id, true))
        yield* command((call) => Machines.complete(call, second.token, { run: run.id, generation: 2, sha256 }))
        const result = yield* inspect(run.id)
        assert.deepStrictEqual(result.run.output, { sha256 })
        assert.deepStrictEqual(result.attempts.map((a) => a.outcome), ["expired", "completed"])
        const pending = yield* enqueue("cancel")
        assert.isNull(yield* command((call) => Machines.claim(call, second.token)))
        yield* command((call) => Machines.claim(call, first.token))
        yield* cancel(pending.id, id)
        yield* command((call) => Machines.fail(call, first.token, { run: pending.id, generation: 1 }))
        assert.strictEqual((yield* inspect(pending.id)).run.status, "cancelled")
        yield* command((call) => Machines.revoke(call, first.id))

        const changes = yield* db.select({ name: outbox.name }).from(outbox)
          .where(and(eq(outbox.resourceId, first.id), eq(outbox.resource, "machine"))).orderBy(outbox.revision)
        assert.deepStrictEqual(changes.map((change) => change.name), [
          "machine.paired",
          "machine.online",
          "machine.offline",
          "machine.online",
          "machine.revoked"
        ])
        assert.strictEqual(
          (yield* Effect.flip(command((call) => Machines.claim(call, first.token))))._tag,
          "Unauthorized"
        )
      }).pipe(Effect.provide(runtime))
    }),
    30000
  )
})
