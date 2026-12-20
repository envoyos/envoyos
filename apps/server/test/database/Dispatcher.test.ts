import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import * as Scheduler from "@envoyos/database/Scheduler"
import { Wakeups } from "@envoyos/database/Wakeups"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { submit } from "@envoyos/workflows/Runs"
import { runs } from "@envoyos/workflows/Schema"
import { eq } from "drizzle-orm"
import { Cause, ConfigProvider, Duration, Effect, Fiber, Logger } from "effect"
import { TestClock } from "effect/testing"
import { WorkflowEngine } from "effect/workflow"
import { randomUUID } from "node:crypto"

import { serverConfig } from "../../src/config/ServerConfig.ts"
import { stages } from "../../src/modules/workflows/Dispatcher.ts"
import { alpha, domain } from "../fixtures/Applications.ts"
import { withoutTable } from "../fixtures/TableOutage.ts"
import { Postgres } from "../setup/Postgres.ts"

layer(Postgres.layer, { timeout: "90 seconds" })("Dispatcher", (it) => {
  it.effect("a failing stage does not stop delivery, and its failure is logged with the cause", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const config = yield* serverConfig.pipe(
        Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ DOMAIN: domain })))
      )
      const entries: Array<{ readonly message: unknown; readonly cause: Cause.Cause<unknown> }> = []
      const capture = Logger.make<unknown, void>(({ message, cause }) => {
        entries.push({ message, cause })
      })
      const tasks = Object.entries(stages({ ...config, apps: [alpha] })).map(([stage, run]) => ({
        name: "Workflows." + stage,
        run
      }))
      const settings = { ceiling: Duration.minutes(5), fallback: Duration.seconds(5), concurrency: 2 }

      yield* Effect.gen(function*() {
        const db = yield* Database
        const account = OwnerId.make(randomUUID())
        yield* db.insert(owner).values({ id: account })
        const run = yield* submit({
          app: "alpha",
          owner: account,
          job: "demo.echo",
          key: randomUUID(),
          input: { message: "Hello" }
        })

        yield* withoutTable(
          "workflows.schedules",
          Effect.gen(function*() {
            const scheduler = yield* Effect.forkChild(Scheduler.run(tasks, settings))

            // The memory engine registers no workflow, so a reserved run is as far as delivery gets here.
            while ((yield* db.select().from(runs).where(eq(runs.id, run.id)))[0].status === "queued") {
              yield* TestClock.withLive(Effect.sleep("20 millis"))
            }

            yield* Fiber.interrupt(scheduler)
          }).pipe(Effect.scoped)
        )
      }).pipe(Effect.provide([runtime, WorkflowEngine.layerMemory, Wakeups.disabled, Logger.layer([capture])]))

      const failures = entries.filter(({ message }) => String(message).includes("Workflows.schedules failed"))

      assert.lengthOf(failures, 1)
      assert.isTrue(Cause.hasFails(failures[0].cause))
    }))
})
