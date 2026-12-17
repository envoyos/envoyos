import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { passkeys } from "@envoyos/identity/passkeys/index"
import { issueBootstrap } from "@envoyos/identity/passkeys/Owner"
import { credentials, owner } from "@envoyos/identity/passkeys/Schema"
import { initializeSetup, reopenSetup } from "@envoyos/identity/passkeys/Setup"
import { Clock, Effect, Redacted, Schema } from "effect"

import { enrollment } from "../fixtures/Attestations.ts"
import { Postgres } from "../setup/Postgres.ts"

const challenge = Schema.decodeUnknownEffect(Schema.Struct({ result: Schema.Struct({ challenge: Schema.String }) }))
const origin = "https://os.localhost"

layer(Postgres.layer, { timeout: "90 seconds" })("Passkeys", (it) => {
  it.effect("accepts one owner under concurrent enrollment and invalidates bootstrap", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres

    yield* Effect.gen(function*() {
      const db = yield* Database
      yield* initializeSetup
      const [initial] = yield* db.select().from(owner)
      assert.strictEqual(initial.setupMode, "browser")
      yield* db.update(owner).set({ expiresAt: 0 })
      yield* initializeSetup
      const [expired] = yield* db.select().from(owner)
      assert.strictEqual(expired.expiresAt, 0)
      const now = yield* Clock.currentTimeMillis
      const command = (op: string, input: unknown) =>
        db.transaction((tx) =>
          passkeys({ tx, now, origin, actor: undefined, traceId: "passkeys", apps: [] }, op, input)
        )

      const begin = command("begin", { mode: "bootstrap" }).pipe(Effect.flatMap(challenge))
      assert.strictEqual((yield* Effect.flip(begin))._tag, "Unauthorized")
      yield* reopenSetup
      const stale = yield* begin
      const complete = (index: 0 | 1, value: string) => command("finish", {
        ...enrollment(index, value, origin),
        workspaceName: "Studio",
        displayName: "Casey"
      })
      yield* reopenSetup
      assert.strictEqual((yield* Effect.flip(complete(0, stale.result.challenge)))._tag, "Unauthorized")

      const secret = Redacted.value(yield* issueBootstrap)
      assert.strictEqual((yield* Effect.flip(begin))._tag, "Unauthorized")
      const protectedStart = yield* command("begin", { mode: "bootstrap", secret }).pipe(Effect.flatMap(challenge))
      yield* reopenSetup
      assert.strictEqual((yield* Effect.flip(complete(0, protectedStart.result.challenge)))._tag, "Unauthorized")
      const first = yield* begin
      const second = yield* begin

      const outcomes = yield* Effect.all([
        complete(0, first.result.challenge).pipe(Effect.result),
        complete(1, second.result.challenge).pipe(Effect.result)
      ], { concurrency: 2 })

      assert.sameMembers(outcomes.map((result) => result._tag), ["Success", "Failure"])
      assert.lengthOf(yield* db.select().from(credentials), 1)
      yield* initializeSetup
      const [enrolled] = yield* db.select().from(owner)
      assert.strictEqual(enrolled.workspaceName, "Studio")
      assert.strictEqual(enrolled.displayName, "Casey")
      assert.isNull(enrolled.bootstrap)
      assert.strictEqual((yield* Effect.flip(reopenSetup))._tag, "Unauthorized")
      assert.strictEqual((yield* Effect.flip(issueBootstrap))._tag, "Unauthorized")
      assert.strictEqual((yield* Effect.flip(begin))._tag, "Unauthorized")
    }).pipe(Effect.provide(runtime))
  }))
})
