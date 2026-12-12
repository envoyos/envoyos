import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { passkeys } from "@envoyos/identity/passkeys/index"
import { issueBootstrap } from "@envoyos/identity/passkeys/Owner"
import { credentials } from "@envoyos/identity/passkeys/Schema"
import { Clock, Effect, Redacted, Schema } from "effect"

import { enrollment } from "../fixtures/Attestations.ts"
import { Postgres } from "../setup/Postgres.ts"

const challenge = Schema.decodeUnknownEffect(Schema.Struct({ result: Schema.Struct({ challenge: Schema.String }) }))
const origin = "https://auth.envoyos.localhost"

layer(Postgres.layer, { timeout: "90 seconds" })("Passkeys", (it) => {
  it.effect("accepts one owner under concurrent enrollment and invalidates bootstrap", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres

    yield* Effect.gen(function*() {
      const db = yield* Database
      const secret = Redacted.value(yield* issueBootstrap)
      const now = yield* Clock.currentTimeMillis
      const command = (op: string, input: unknown) =>
        db.transaction((tx) =>
          passkeys({ tx, now, origin, actor: undefined, traceId: "passkeys", apps: [] }, op, input)
        )

      const begin = command("begin", { mode: "bootstrap", secret }).pipe(Effect.flatMap(challenge))
      const first = yield* begin
      const second = yield* begin

      const outcomes = yield* Effect.all([
        command("finish", enrollment(0, first.result.challenge, origin)).pipe(Effect.result),
        command("finish", enrollment(1, second.result.challenge, origin)).pipe(Effect.result)
      ], { concurrency: 2 })

      assert.sameMembers(outcomes.map((result) => result._tag), ["Success", "Failure"])
      assert.lengthOf(yield* db.select().from(credentials), 1)
      assert.strictEqual((yield* Effect.flip(issueBootstrap))._tag, "Unauthorized")
      assert.strictEqual((yield* Effect.flip(begin))._tag, "Unauthorized")
    }).pipe(Effect.provide(runtime))
  }))
})
