import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { outbox } from "@envoyos/events/Schema"
import { deviceAccess } from "@envoyos/identity/access/Devices"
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
import { asRequest } from "../fixtures/Request.ts"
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
      const command = Effect.fnUntraced(function*<A, E, R>(work: () => Effect.Effect<A, E, R>) {
        const db = yield* Database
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
        const request = yield* command(() => deviceAccess("pair", {
          app: "alpha",
          kind: "worker",
          label,
          actions: ["execute"]
        })).pipe(Effect.flatMap(paired))
        yield* command(() => deviceAccess("approve", request))
        const { token } = yield* command(() => deviceAccess("poll", request)).pipe(Effect.flatMap(issued))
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
        yield* command(() => Machines.heartbeat(first.token, 2))
        assert.isNull(yield* command(() => Machines.claim(first.token)))
        assert.strictEqual(
          (yield* Effect.flip(command(() => authorize(first.token, "alpha", "read", objectId))))._tag,
          "Forbidden"
        )
        yield* command(() => Machines.configure(first.id, ["image.checksum"], 1))
        yield* command(() => Machines.configure(second.id, ["image.checksum"], 1))

        const lease = yield* command(() => Machines.claim(first.token))
        assert.include(lease, { run: run.id, generation: 1 })

        const worker = yield* command(() => Machines.inspect(first.id))
        assert.include(worker.attempts[0], { run: run.id, active: true })
        yield* command(() => Machines.inspect(DeviceId.make(randomUUID()))).pipe(
          expectFailure({ _tag: "Missing" })
        )
        assert.isEmpty((yield* command(() => Machines.inspect(second.id))).attempts)

        const next = yield* enqueue("secondary")
        assert.isNull(yield* command(() => Machines.claim(first.token)))
        yield* cancel(next.id, id)
        yield* TestClock.adjust("46 seconds")
        assert.isFalse((yield* command(() => Machines.inspect(first.id))).attempts[0].active)

        yield* Machines.expire
        yield* Machines.expire
        assert.strictEqual((yield* inspect(run.id)).run.status, "waiting_capacity")

        yield* command(() => Machines.heartbeat(second.token, 1))
        const takeover = yield* command(() => Machines.claim(second.token))
        assert.include(takeover, { run: run.id, generation: 2 })
        yield* command(() => Machines.heartbeat(first.token, 1))
        const stale = command(() => Machines.complete(first.token, { run: run.id, generation: 1, sha256 }))
        assert.strictEqual((yield* Effect.flip(stale))._tag, "Unauthorized")

        yield* command(() => Machines.drain(second.id, true))
        yield* command(() => Machines.complete(second.token, { run: run.id, generation: 2, sha256 }))
        const result = yield* inspect(run.id)
        assert.deepStrictEqual(result.run.output, { sha256 })
        assert.deepStrictEqual(result.attempts.map((a) => a.outcome), ["expired", "completed"])
        const pending = yield* enqueue("cancel")
        assert.isNull(yield* command(() => Machines.claim(second.token)))
        yield* command(() => Machines.claim(first.token))
        yield* cancel(pending.id, id)
        yield* command(() => Machines.fail(first.token, { run: pending.id, generation: 1 }))
        assert.strictEqual((yield* inspect(pending.id)).run.status, "cancelled")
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
        assert.strictEqual(
          (yield* Effect.flip(command(() => Machines.claim(first.token))))._tag,
          "Unauthorized"
        )
      }).pipe(Effect.provide(runtime))
    }),
    30000
  )
})
