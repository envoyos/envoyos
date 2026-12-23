import { assert, layer } from "@effect/vitest"
import { secretHex } from "@envoyos/crypto/Random"
import { Database, type Transaction } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { events, vault } from "@envoyos/identity/Schema"
import { resumeService, suspendedServices } from "@envoyos/identity/SuspendedCredentials"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { and, eq } from "drizzle-orm"
import { ConfigProvider, Effect, FileSystem, Layer, Redacted } from "effect"
import { FetchHttpClient } from "effect/http"
import { randomUUID } from "node:crypto"

import { asRequest, transactAs } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"

const ring = (current: string, keys: Record<string, string>) => Credentials.layer.pipe(Layer.provide([
  FetchHttpClient.layer,
  ConfigProvider.layer(ConfigProvider.fromUnknown({ VAULT_FILE: "test" })),
  FileSystem.layerNoop({ readFileString: () => Effect.succeed(JSON.stringify({ current, keys })) })
]))

layer(Postgres.layer, { timeout: "90 seconds" })("Credentials", (it) => {
  it.effect("resumes rotation after a restart and rejects ciphertext moved to another record", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const actor = { id: OwnerId.make(randomUUID()), kind: "owner", fresh: true } as const
      const call = (tx: Transaction) => ({
        tx,
        actor,
        apps: [],
        now: 0,
        origin: "https://os.localhost",
        traceId: randomUUID()
      })
      const marker = randomUUID()
      const a = secretHex()
      const b = secretHex()

      yield* Effect.gen(function*() {
        const db = yield* Database
        const store = Effect.gen(function*() {
          const service = yield* Credentials
          return yield* db.transaction((tx) =>
            service.store("integrations", "fixture", Redacted.make(marker)).pipe(asRequest(call(tx)))
          )
        })
        const ids = yield* Effect.all([store, store]).pipe(Effect.provide(ring("a", { a })))
        const rotate = Effect.gen(function*() {
          const service = yield* Credentials
          return yield* db.transaction((tx) => service.rotate().pipe(asRequest(call(tx))))
        }).pipe(Effect.provide(ring("b", { a, b })))
        const read = Effect.gen(function*() {
          const service = yield* Credentials
          for (const id of ids) {
            const matches = yield* db.transaction((tx) =>
              service.use(id, "integrations", "fixture", (key) => Effect.succeed(Redacted.value(key) === marker)).pipe(
                asRequest(call(tx))
              )
            )
            assert.isTrue(matches)
          }
        })

        assert.strictEqual((yield* Effect.flip(read.pipe(Effect.provide(ring("b", { b })))))._tag, "VaultError")
        assert.isFalse((yield* rotate).complete)
        yield* read.pipe(Effect.provide(ring("b", { a, b })))
        assert.isFalse((yield* rotate).complete)
        assert.isTrue((yield* rotate).complete)
        yield* read.pipe(Effect.provide(ring("b", { b })))

        const rows = yield* db.select().from(vault)
        assert.notInclude(JSON.stringify([rows, yield* db.select().from(events)]), marker)
        yield* db.update(vault).set({ ciphertext: rows[0].ciphertext }).where(eq(vault.id, rows[1].id))
        const moved = yield* Effect.flip(read.pipe(Effect.provide(ring("b", { b }))))
        assert.strictEqual(moved._tag, "VaultError")
        assert.instanceOf(moved._tag === "VaultError" ? moved.cause : undefined, Error)
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("asks to reconnect a suspended credential and reports a missing one, never as a lost session", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const actor = { id: OwnerId.make(randomUUID()), kind: "owner", fresh: true } as const
      const call = (tx: Transaction) => ({
        tx,
        actor,
        apps: [],
        now: 0,
        origin: "https://os.localhost",
        traceId: "use"
      })

      yield* Effect.gen(function*() {
        const db = yield* Database
        const service = yield* Credentials
        const id = yield* db.transaction((tx) =>
          service.store("integrations", "fixture", Redacted.make("k")).pipe(asRequest(call(tx)))
        )
        const use = (id: string) =>
          db.transaction((tx) =>
            service.use(id, "integrations", "fixture", () => Effect.void).pipe(asRequest(call(tx)))
          )

        yield* db.update(vault).set({ suspended: true }).where(eq(vault.id, id))

        assert.strictEqual((yield* Effect.flip(use(id)))._tag, "Reauthorize")
        assert.strictEqual((yield* Effect.flip(use(randomUUID())))._tag, "Missing")
      }).pipe(Effect.provide([ring("a", { a: secretHex() }), runtime]))
    }))

  it.effect("resumes the reviewed suspended credentials of one service and leaves the others suspended", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const owner = OwnerId.make(randomUUID())
      const actor = { id: owner, kind: "owner", fresh: true } as const
      const record = (service: string) => ({
        id: randomUUID(),
        owner,
        service,
        purpose: "fixture",
        version: "a",
        createdAt: 0,
        rotatedAt: 0,
        suspended: true,
        ciphertext: "sealed"
      })

      yield* Effect.gen(function*() {
        const db = yield* Database
        yield* db.insert(vault).values(["agent", "agent", "memory", "integrations"].map(record))
        const suspended = (service: string) =>
          db.$count(vault, and(eq(vault.owner, owner), eq(vault.service, service), eq(vault.suspended, true)))
        const resume = (service: "agent" | "sync", count: number) =>
          resumeService(service, count).pipe(transactAs(actor), Effect.flip, Effect.map((error) => error._tag))

        const listed = yield* suspendedServices().pipe(transactAs(actor))
        const stale = yield* resume("agent", 1)
        const unchanged = yield* suspended("agent")
        const none = yield* resume("sync", 1)
        const stalled = yield* resumeService("agent", 2).pipe(
          transactAs({ ...actor, fresh: false }),
          Effect.flip,
          Effect.map((error) => error._tag)
        )
        const resumed = yield* resumeService("agent", 2).pipe(transactAs(actor))
        const audited = yield* db.select({ target: events.target }).from(events).where(
          and(eq(events.actor, owner), eq(events.action, "credential.resume-service"))
        )

        assert.deepStrictEqual(listed, [{ service: "agent", suspended: 2 }, { service: "memory", suspended: 1 }])
        assert.strictEqual(stale, "Conflict")
        assert.strictEqual(unchanged, 2)
        assert.strictEqual(none, "Missing")
        assert.strictEqual(stalled, "FreshSignInRequired")
        assert.deepStrictEqual(resumed, { service: "agent", resumed: 2 })
        assert.deepStrictEqual(
          [yield* suspended("agent"), yield* suspended("memory"), yield* suspended("integrations")],
          [0, 1, 1]
        )
        assert.deepStrictEqual(audited, [{ target: "agent" }])
      }).pipe(Effect.provide(runtime))
    }))
})
