import { assert, layer } from "@effect/vitest"
import { Cause, ConfigProvider, Effect, Logger } from "effect"
import { WorkflowEngine } from "effect/workflow"

import { serverConfig } from "../../src/config/ServerConfig.ts"
import { tick } from "../../src/modules/workflows/Dispatcher.ts"
import { domain } from "../fixtures/Applications.ts"
import { withoutTable } from "../fixtures/TableOutage.ts"
import { Postgres } from "../setup/Postgres.ts"

layer(Postgres.layer, { timeout: "90 seconds" })("Dispatcher", (it) => {
  it.effect("logs a failed schedule submission once with its cause and keeps dispatching", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const config = yield* serverConfig.pipe(
        Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ DOMAIN: domain })))
      )
      const entries: Array<{ readonly message: unknown; readonly cause: Cause.Cause<unknown> }> = []
      const capture = Logger.make<unknown, void>(({ message, cause }) => {
        entries.push({ message, cause })
      })

      yield* withoutTable("workflows.schedules", tick(config)).pipe(
        Effect.provide([runtime, WorkflowEngine.layerMemory, Logger.layer([capture])])
      )

      const failures = entries.filter(({ message }) => String(message).includes("Schedule submission failed"))

      assert.lengthOf(failures, 1)
      assert.isTrue(Cause.hasFails(failures[0].cause))
    }))
})
