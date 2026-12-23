/**
 * The installed session protocol: how an app signs its owner in, checks a token and watches for revocation.
 */
import { assert, describe, layer } from "@effect/vitest"
import { change } from "@envoyos/applications/Registry"
import { sql } from "drizzle-orm"
import { Effect } from "effect"

import { journalSession } from "../fixtures/InstalledSession.ts"
import { inRequest } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"

const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Postgres, ({ runtime }) => Effect.provide(effect, runtime))

layer(Postgres.layer, { timeout: "90 seconds" })("Installed sessions", (it) => {
  it.effect("refuses to begin a sign-in for another app's credential, a browser origin or another binding", () =>
    inRuntime(Effect.gen(function*() {
      const { send, begin, journal, tasks } = yield* journalSession

      assert.strictEqual((yield* send(begin, tasks.token)).status, 401)
      assert.strictEqual((yield* send(begin, journal.token, { origin: journal.installation.origin })).status, 401)
      assert.strictEqual((yield* send({ ...begin, installation: tasks.installation.id })).status, 401)
      assert.strictEqual((yield* send({ ...begin, origin: tasks.installation.origin })).status, 401)
    })))

  it.effect("sends the owner to the home app and back to the app's callback", () =>
    inRuntime(Effect.gen(function*() {
      const { flow, callback, binding } = yield* journalSession

      assert.strictEqual(flow.home, "https://home.os.localhost")
      assert.strictEqual(callback.origin + callback.pathname, binding.origin + "/auth/callback")
    })))

  it.effect("exchanges an authorization code once", () =>
    inRuntime(Effect.gen(function*() {
      const { send, exchange } = yield* journalSession

      assert.strictEqual((yield* send(exchange)).status, 401)
    })))

  it.effect("signs a short-lived decision with the owner's actor and the app's granted operations", () =>
    inRuntime(Effect.gen(function*() {
      const { authorize, token, binding, actor } = yield* journalSession

      const session = yield* authorize(token)

      assert.containsSubset(session, { ...binding, actor })
      assert.deepStrictEqual(session.operations, [
        "agents.run",
        "connections.execute",
        "connections.list",
        "entries.read",
        "intelligence.use",
        "notifications.send",
        "search.index",
        "services.background",
        "sharing.documents"
      ])
      assert.isAtMost(session.ttl, 15000)
      assert.isAbove(session.ttl, 0)
    })))

  // A row lock is a write: it stamps the row's xmax with the locking transaction. Re-authorizing only reads.
  it.effect("re-authorizes a token without locking the installation row", () =>
    inRuntime(Effect.gen(function*() {
      const { authorize, token, db, journal } = yield* journalSession
      const locker = db.execute<{ xmax: string }>(
        sql`select xmax::text from core.installations where id = ${journal.installation.id}`
      ).pipe(Effect.map((result) => result.rows[0]?.xmax))

      const before = yield* locker
      assert.isDefined(before)
      for (let index = 0; index < 3; index++) yield* authorize(token)

      assert.strictEqual(yield* locker, before)
    })))

  it.effect("refuses to authorize the owner's token for another app", () =>
    inRuntime(Effect.gen(function*() {
      const { send, token, tasks } = yield* journalSession

      const response = yield* send(
        {
          _tag: "Authorize",
          token,
          installation: tasks.installation.id,
          application: tasks.installation.slug,
          origin: tasks.installation.origin
        },
        tasks.token
      )

      assert.strictEqual(response.status, 401)
    })))

  it.effect("opens a watch with an Alive frame only for the app's own credential", () =>
    inRuntime(Effect.gen(function*() {
      const { send, binding, tasks } = yield* journalSession

      // The watch answers after the credential check commits and starts with an Alive frame.
      const watch = yield* send({ _tag: "Watch" })

      assert.strictEqual(watch.headers.get("content-type"), "application/x-ndjson")
      const signals = watch.body!.getReader()
      const first = new TextDecoder().decode((yield* Effect.promise(() => signals.read())).value)
      assert.deepStrictEqual(JSON.parse(first), { ...binding, _tag: "Alive", generation: 0 })
      yield* Effect.promise(() => signals.cancel())
      assert.strictEqual((yield* send({ _tag: "Watch" }, tasks.token)).status, 401)
    })))

  it.effect("refuses measurements from an app that does not declare telemetry", () =>
    inRuntime(Effect.gen(function*() {
      const { send } = yield* journalSession
      const measurement = { operation: "document.read", durationMs: 3, outcome: "Success" }

      assert.strictEqual((yield* send({ _tag: "Telemetry", measurements: [measurement] })).status, 403)
    })))

  it.effect("reports which operations the owner's token may use", () =>
    inRuntime(Effect.gen(function*() {
      const { post, send, read, tasks } = yield* journalSession

      assert.containsSubset(yield* post(read), { availability: { _tag: "Available" } })
      assert.containsSubset(yield* post({ ...read, operation: "entries.write" }), { availability: { _tag: "Denied" } })
      assert.containsSubset(yield* post({ ...read, operation: "connections.list" }), {
        availability: { _tag: "Available" }
      })
      assert.strictEqual((yield* send(read, tasks.token)).status, 401)
    })))

  describe("a disabled app", () => {
    const owner = Effect.fnUntraced(
      function*(context: Effect.Success<typeof journalSession>, action: "disable" | "enable", revision: number) {
        yield* context.db.transaction((tx) =>
          inRequest(tx, context.actor)(change(context.journal.installation.id, { action, revision }))
        )
      }
    )

    it.effect("refuses its background calls and its owner's token", () =>
      inRuntime(Effect.gen(function*() {
        const context = yield* journalSession
        const { send, background, token } = context

        yield* owner(context, "disable", 1)

        assert.strictEqual((yield* send(background)).status, 401)
        assert.strictEqual((yield* send({ _tag: "Authorize", token })).status, 401)
      })))

    it.effect("accepts background calls again once enabled but not the tokens issued before", () =>
      inRuntime(Effect.gen(function*() {
        const context = yield* journalSession
        const { send, post, background, read, token } = context

        yield* owner(context, "disable", 1)
        yield* owner(context, "enable", 2)

        assert.strictEqual((yield* send({ _tag: "Authorize", token })).status, 401)
        assert.strictEqual((yield* send(read)).status, 401)
        assert.containsSubset(yield* post(background), { allowed: true, value: { failure: "NotConfigured" } })
      })))
  })
})
