import { assert, layer } from "@effect/vitest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import type { Actor } from "@envoyos/identity/Contract"
import { passkeys } from "@envoyos/identity/passkeys/index"
import { issueBootstrap } from "@envoyos/identity/passkeys/Owner"
import { passwordAccess } from "@envoyos/identity/passkeys/Password"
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
      const password = opaqueToken()
      const setup = { mode: "setup", username: "Casey", password, workspaceName: "Studio", displayName: "Casey" }
      const access = (input: unknown, actor?: Actor) =>
        db.transaction((tx) => passwordAccess({ tx, now, origin, actor, traceId: "owner", apps: [] }, input))
      const command = (op: string, input: unknown, actor?: Actor, home = origin) =>
        db.transaction((tx) => passkeys({ tx, now, origin: home, actor, traceId: "passkeys", apps: [] }, op, input))

      assert.isTrue(yield* Effect.isFailure(access(setup)))
      yield* reopenSetup
      assert.isTrue(yield* Effect.isFailure(access({ ...setup, password: "short" })))
      assert.isTrue(yield* Effect.isFailure(access({ ...setup, username: "bad name" })))
      assert.isTrue(yield* Effect.isFailure(command("begin", { mode: "bootstrap" })))

      const stale = Redacted.value(yield* issueBootstrap)
      const secret = Redacted.value(yield* issueBootstrap)
      assert.isTrue(yield* Effect.isFailure(access(setup)))
      assert.isTrue(yield* Effect.isFailure(access({ ...setup, secret: stale })))

      const claim = access({ ...setup, secret }).pipe(Effect.result)
      const outcomes = yield* Effect.all([claim, claim], { concurrency: 2 })
      assert.sameMembers(outcomes.map((result) => result._tag), ["Success", "Failure"])
      const winner = outcomes.find((outcome) => outcome._tag === "Success")
      assert(winner)
      const { login, result } = winner.success
      assert.lengthOf(result.codes!, 8)
      assert.lengthOf(yield* db.select().from(credentials), 0)
      yield* initializeSetup
      const [enrolled] = yield* db.select().from(owner)
      assert.strictEqual(enrolled.workspaceName, "Studio")
      assert.strictEqual(enrolled.username, "casey")
      assert.notInclude(enrolled.passwordHash!, password)
      assert.isNull(enrolled.bootstrap)
      assert.isTrue(yield* Effect.isFailure(reopenSetup))
      assert.isTrue(yield* Effect.isFailure(issueBootstrap))
      assert.isTrue(yield* Effect.isFailure(access({ ...setup, secret })))

      const signIn = { mode: "login", username: "casey", password }
      assert.isTrue(yield* Effect.isFailure(access({ ...signIn, password: opaqueToken() })))
      assert.isTrue(yield* Effect.isFailure(access({ ...signIn, username: "someone" })))
      assert.deepStrictEqual((yield* access(signIn)).login, login)

      const add = { mode: "add" }
      assert.isTrue(yield* Effect.isFailure(command("begin", add)))
      assert.isTrue(yield* Effect.isFailure(command("begin", add, login, "https://workspace.localhost")))
      const first = yield* command("begin", add, login).pipe(Effect.flatMap(challenge))
      yield* command("finish", enrollment(0, first.result.challenge, origin), login)
      assert.lengthOf(yield* db.select().from(credentials), 1)

      const change = { ...signIn, mode: "change", password: opaqueToken() }
      assert.isTrue(yield* Effect.isFailure(access(change, { ...login, fresh: false })))
      assert.isTrue(yield* Effect.isFailure(access(change, { ...login, kind: "guest" })))
      yield* access(change, login)
      assert.isTrue(yield* Effect.isFailure(access(signIn)))
      yield* access({ ...change, mode: "login" })
      assert.lengthOf(yield* db.select().from(credentials), 1)

      const recover = { ...signIn, mode: "recover", secret: result.codes![0] }
      const recovered = yield* access(recover)
      assert.notDeepEqual(recovered.result.codes, result.codes)
      assert.isTrue(yield* Effect.isFailure(access(recover)))
      assert.lengthOf(yield* db.select().from(credentials), 0)
      assert.deepStrictEqual((yield* access(signIn)).login, login)
      const [reset] = yield* db.select().from(owner)
      assert.notStrictEqual(enrolled.passwordHash, reset.passwordHash)
    }).pipe(Effect.provide(runtime))
  }))
})
