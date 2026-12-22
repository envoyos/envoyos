/**
 * What an installed app may do with its credential, what the owner sees about it, and the evidence access leaves.
 */
import { assert, layer } from "@effect/vitest"
import { decide } from "@envoyos/applications/Access"
import { change, inventory, requireCredential } from "@envoyos/applications/Registry"
import { history } from "@envoyos/applications/Schema"
import { events } from "@envoyos/identity/Schema"
import { expectFailure } from "@envoyos/testing/Failures"
import { and, eq } from "drizzle-orm"
import { Effect } from "effect"

import { setup } from "../../src/modules/agents/Http.ts"
import { serviceUsage } from "../../src/modules/workspace/ServiceUsage.ts"
import { deployment, publisher } from "../fixtures/Deployment.ts"
import { Postgres } from "../setup/Postgres.ts"

const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Postgres, ({ runtime }) => Effect.provide(effect, runtime))

const read = { operation: "entries.read", resource: "entry" }

// Journal and Tasks, installed from their signed releases.
const installed = Effect.gen(function*() {
  const context = yield* deployment
  const journal = yield* context.install(publisher("journal", true)("1.0.0"))
  const tasks = yield* context.install(publisher("tasks")("1.0.0"))
  const lastUsed = Effect.map(
    context.transaction(inventory()),
    (rows) => rows.find((row) => row.id === journal.id)?.lastUsed
  )

  return { ...context, journal, tasks, lastUsed }
})

layer(Postgres.layer, { timeout: "90 seconds" })("Installation access", (it) => {
  it.effect("refuses one app's credential for another app", () =>
    inRuntime(Effect.gen(function*() {
      const { transaction, journal, tasks } = yield* installed

      yield* transaction(requireCredential(journal.id, tasks.credential)).pipe(expectFailure({ _tag: "Unauthorized" }))
    })))

  it.effect("allows a granted operation and denies one the owner did not grant", () =>
    inRuntime(Effect.gen(function*() {
      const { transaction, journal } = yield* installed

      yield* transaction(Effect.gen(function*() {
        const row = yield* requireCredential(journal.id, journal.credential)

        assert.strictEqual((yield* decide(row, read)).decision, "allow")
        assert.strictEqual((yield* decide(row, { ...read, operation: "entries.write" })).decision, "deny")
      }))
    })))

  it.effect("records an app's last use at most once a minute", () =>
    inRuntime(Effect.gen(function*() {
      const { transaction, at, journal, lastUsed } = yield* installed
      const use = (now: number) =>
        transaction(Effect.flatMap(
          requireCredential(journal.id, journal.credential),
          (row) => decide(row, read).pipe(at(now))
        ))

      yield* use(1234)
      yield* use(61234)
      assert.strictEqual(yield* lastUsed, 1234)

      yield* use(61235)
      assert.strictEqual(yield* lastUsed, 61235)
    })))

  it.effect("records only denied access in the app's history and the audit log", () =>
    inRuntime(Effect.gen(function*() {
      const { db, transaction, journal } = yield* installed

      yield* transaction(Effect.gen(function*() {
        const row = yield* requireCredential(journal.id, journal.credential)
        yield* decide(row, read)
        yield* decide(row, { ...read, operation: "entries.write" })
      }))

      const recorded = yield* db.select({ outcome: history.outcome }).from(history).where(
        and(eq(history.installation, journal.id), eq(history.action, "access"))
      )
      const audited = yield* db.select({ decision: events.decision }).from(events).where(
        and(eq(events.target, journal.id), eq(events.action, "installation.access"))
      )
      assert.deepStrictEqual(recorded, [{ outcome: "deny" }])
      assert.deepStrictEqual(audited, [{ decision: "deny" }])
    })))

  it.effect("shows the owner the release's dashboard without the app's credential", () =>
    inRuntime(Effect.gen(function*() {
      const { transaction, journal } = yield* installed

      const rows = yield* transaction(inventory())

      assert.deepStrictEqual(rows.find((row) => row.id === journal.id)?.dashboard, [
        { name: "Entry reads", display: "counter", metric: "traces", operation: "read" }
      ])
      assert.isFalse(JSON.stringify(rows).includes(journal.credential))
    })))

  it.effect("offers the release's agent templates to the owner and nobody else", () =>
    inRuntime(Effect.gen(function*() {
      const { transaction, anonymous, journal } = yield* installed

      const options = yield* transaction(setup())

      assert.deepStrictEqual(options.find((item) => item.id === journal.id)?.templates, [
        { name: "assistant", description: "Draft a summary", instructions: "Summarize the task" }
      ])
      yield* transaction(setup().pipe(anonymous)).pipe(expectFailure({ _tag: "Unauthorized" }))
    })))

  it.effect("lists the apps that depend on a service by their current grants", () =>
    inRuntime(Effect.gen(function*() {
      const { transaction, journal, tasks } = yield* installed
      const before = yield* serviceUsage(false)
      assert.deepStrictEqual(before.dependents("Models"), ["journal", "tasks"])
      assert.deepStrictEqual(before.dependents("Object storage"), [])

      yield* transaction(change(tasks.id, { action: "grants", revision: 1, grants: ["entries.read", "entries.write"] }))

      const after = yield* serviceUsage(false)
      assert.deepStrictEqual(after.dependents("Models"), ["journal"])
      assert.deepStrictEqual(after.dependents("Inbox"), ["journal"])
      assert.deepStrictEqual((yield* transaction(setup())).map((item) => item.id), [journal.id])
    })))
})
