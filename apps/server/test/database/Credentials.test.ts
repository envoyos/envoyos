import { assert, layer } from "@effect/vitest"
import { secretHex } from "@envoyos/crypto/Random"
import { Database, type Transaction } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { events, vault } from "@envoyos/identity/Schema"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { eq } from "drizzle-orm"
import { ConfigProvider, Effect, FileSystem, Layer, Redacted } from "effect"
import { FetchHttpClient } from "effect/http"
import { randomUUID } from "node:crypto"

import { asRequest } from "../fixtures/Request.ts"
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
})
