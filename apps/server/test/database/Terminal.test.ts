import { assert, layer } from "@effect/vitest"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { devices } from "@envoyos/identity/access/Schema"
import { DeviceId, OwnerId } from "@envoyos/sdk/Identifiers"
import { eq } from "drizzle-orm"
import { Clock, Deferred, Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { terminal } from "../../src/modules/identity/Terminal.ts"
import { asRequest } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"

layer(Postgres.layer, { timeout: "90 seconds" })("Terminal", (it) => {
  it.effect("reads a snapshot without locking the device row", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* TestClock.withLive(Effect.gen(function*() {
        const db = yield* Database
        const token = randomUUID()
        const id = DeviceId.make(randomUUID())
        const owner = OwnerId.make(randomUUID())
        const now = yield* Clock.currentTimeMillis
        yield* db.insert(devices).values({
          id,
          owner,
          label: "Laptop",
          kind: "terminal",
          app: "system",
          actions: ["inspect"],
          nextPoll: 0,
          pairUntil: 0,
          tokenDigest: sha256Base64Url(token),
          expires: now + 600000
        })

        const read = yield* Deferred.make<void>()
        const release = yield* Deferred.make<void>()
        const open = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const call = { tx, now, apps: [], origin: "local", traceId: randomUUID(), actor: undefined }
            const snapshot = yield* terminal(token, "whoami", []).pipe(asRequest(call))
            yield* Deferred.succeed(read, void 0)
            yield* Deferred.await(release)
            return yield* snapshot
          })
        ).pipe(Effect.forkChild)
        yield* Deferred.await(read)

        // Only logout locks the device, so the owner can rename or revoke it while another command is still open.
        yield* db.update(devices).set({ label: "Renamed" }).where(eq(devices.id, id)).pipe(
          Effect.timeout("2 seconds")
        )

        yield* Deferred.succeed(release, void 0)
        assert.containsSubset(yield* Fiber.join(open), { command: "whoami", data: { device: id, label: "Laptop" } })
      })).pipe(Effect.provide(runtime))
    }))
})
