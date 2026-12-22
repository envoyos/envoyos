/**
 * Owner controls over an installed app: release changes, lookups and workload controls.
 */
import { assert, describe, layer } from "@effect/vitest"
import { schedules } from "@envoyos/workflows/scheduling/Schema"
import { Effect } from "effect"
import { randomUUID } from "node:crypto"

import { changeQuota, changeSchedule, workloads } from "../../src/modules/workspace/Workloads.ts"
import { installedContext } from "../fixtures/Installation.ts"
import { asRequest } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"
import { exerciseOwnerFailures } from "./OwnerFailures.ts"
import { exerciseReleaseFreshness } from "./ReleaseChanges.ts"

const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Postgres, ({ runtime }) => Effect.provide(effect, runtime))

layer(Postgres.layer, { timeout: "90 seconds" })("Application deployment", (it) => {
  it.effect("requires a fresh sign-in to change the release but not to cancel one", () => exerciseReleaseFreshness)

  it.effect("answers an unknown application as missing and asks a stale owner to sign in again", () =>
    exerciseOwnerFailures)

  describe("workload controls", () => {
    // An installed app with a daily schedule, and its row in the owner's workload controls.
    const scheduled = Effect.gen(function*() {
      const { db, actor, installation, request } = yield* installedContext
      const schedule = randomUUID()
      yield* db.insert(schedules).values({
        id: schedule,
        owner: actor.id,
        app: installation.id,
        job: "entries.digest",
        input: {},
        rule: { kind: "cron", expression: "0 3 * * *", timezone: "UTC" },
        misfire: "skip",
        catchUpLimit: 1,
        allowOverlap: false,
        nextAt: 86_400_000
      })
      const transaction = <A, E, R>(work: Effect.Effect<A, E, R>) =>
        db.transaction((tx) => asRequest({ ...request, tx })(work))
      const controls = transaction(workloads()).pipe(
        Effect.map((rows) => rows.find((row) => row.app === installation.id))
      )

      return { installation, schedule, transaction, controls }
    })

    it.effect("list an installed app's schedules", () =>
      inRuntime(Effect.gen(function*() {
        const { schedule, controls } = yield* scheduled

        const listed = yield* controls

        assert.deepStrictEqual(listed?.schedules, [{
          id: schedule,
          name: "entries.digest",
          revision: 1,
          paused: false,
          nextRun: 86_400_000
        }])
      })))

    it.effect("pause a schedule at its current revision", () =>
      inRuntime(Effect.gen(function*() {
        const { installation, schedule, transaction, controls } = yield* scheduled

        const paused = yield* transaction(
          changeSchedule({ app: installation.id, id: schedule, revision: 1, paused: true })
        )

        assert.deepStrictEqual(paused, { app: installation.id, id: schedule, revision: 2, paused: true })
        assert.include((yield* controls)?.schedules[0], { paused: true, revision: 2 })
      })))

    it.effect("change the storage quota from the listed limit", () =>
      inRuntime(Effect.gen(function*() {
        const { installation, transaction, controls } = yield* scheduled
        const listed = yield* controls
        if (!listed) return assert.fail("Expected the app's controls")

        const limit = yield* transaction(
          changeQuota({ app: installation.id, previous: listed.storage.limit, limit: 1_000 })
        )

        assert.strictEqual(limit.limit, 1_000)
      })))
  })
})
