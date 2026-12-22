/**
 * Shares of an installed app's files: fixed shares keep their version, live shares follow the latest one.
 */
import { assert, layer } from "@effect/vitest"
import { accessShare } from "@envoyos/sharing/shares/Access"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, Schema } from "effect"

import { inStorage, textCollection } from "../fixtures/InstalledStorage.ts"
import { Postgres } from "../setup/Postgres.ts"

const Reader = Schema.Struct({ session: Schema.String, actions: Schema.Array(Schema.String) })

layer(Postgres.storage, { timeout: "90 seconds" })("Installed storage shares", (it) => {
  it.effect("lets a live share preview the latest version", () =>
    inStorage(Effect.gen(function*() {
      const { installation, put, share, steps, redeem } = yield* textCollection
      const first = yield* put()
      const live = yield* share(first.id, true)
      const reader = yield* redeem(live.token).pipe(Effect.flatMap(Schema.decodeUnknownEffect(Reader)))

      const second = yield* put(first.id)

      assert.deepStrictEqual(reader.actions, ["preview"])
      assert.strictEqual(second.version, 2)
      assert.containsSubset(yield* accessShare(steps([installation]), reader.session, { check: true }), {
        valid: true,
        file: { id: second.id }
      })
      assert.containsSubset(yield* redeem(live.token), { file: { id: second.id } })
    })))

  it.effect("keeps a fixed share on the version it was made for", () =>
    inStorage(Effect.gen(function*() {
      const { put, share, redeem } = yield* textCollection
      const first = yield* put()
      const fixed = yield* share(first.id, false)

      yield* put(first.id)

      assert.containsSubset(yield* redeem(fixed.token), { file: { id: first.id } })
    })))

  it.effect("refuses a share once its app is no longer installed", () =>
    inStorage(Effect.gen(function*() {
      const { put, share, redeem } = yield* textCollection
      const { id } = yield* put()
      const live = yield* share(id, true)

      yield* redeem(live.token, []).pipe(expectFailure({ _tag: "Missing" }))
    })))

  it.effect("refuses a revoked share", () =>
    inStorage(Effect.gen(function*() {
      const { invoke, put, share, redeem } = yield* textCollection
      const { id } = yield* put()
      const fixed = yield* share(id, false)

      yield* invoke("objects.share", { revoke: fixed.id })

      yield* redeem(fixed.token).pipe(expectFailure({ _tag: "Missing" }))
    })))
})
