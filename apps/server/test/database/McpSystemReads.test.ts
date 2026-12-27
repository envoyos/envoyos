/**
 * The reads behind EnvoyOS's own MCP tools, against a real workspace.
 */
import { assert, layer } from "@effect/vitest"
import { SystemReads } from "@envoyos/mcp/System"
import { createHistory, LocalHistory } from "@envoyos/telemetry/Local"
import { TelemetryConfig } from "@envoyos/telemetry/TelemetryConfig"
import { submit } from "@envoyos/workflows/Installed"
import { ConfigProvider, Effect, Layer } from "effect"
import { randomUUID } from "node:crypto"

import { serverConfig } from "../../src/config/ServerConfig.ts"
import { systemReads } from "../../src/modules/mcp/SystemReads.ts"
import { domain } from "../fixtures/Applications.ts"
import { documentRequest, seedNotes } from "../fixtures/InstalledWorker.ts"
import { inRuntime, Postgres } from "../setup/Postgres.ts"

layer(Postgres.layer, { timeout: "90 seconds" })("MCP system reads", (it) => {
  it.effect("answers every tool without a run's input", () =>
    inRuntime(Effect.gen(function*() {
      const { actor, installation } = yield* seedNotes()
      const run = yield* submit(installation.id, actor.id, { ...documentRequest(), input: { title: "Private title" } })
      const config = yield* serverConfig.pipe(
        Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ DOMAIN: domain, FIXTURES: "true" })))
      )
      const history = createHistory()
      history.log({ at: 0, operation: "GET /status" }, 9)

      const local = Layer.mergeAll(
        Layer.fresh(TelemetryConfig.layer).pipe(
          Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ TELEMETRY_PROVIDER: "local" })))
        ),
        Layer.succeed(LocalHistory, history)
      )
      const principal = { owner: actor.id, apps: [], fresh: false, trace: randomUUID() }

      yield* Effect.gen(function*() {
        const read = yield* SystemReads
        const app = installation.slug
        const runs = yield* read({ name: "system.runs", input: { app }, principal })

        assert.containsSubset(runs, { runs: [{ id: run.id, app, job: "document.create", status: "waiting_capacity" }] })
        assert.notInclude(JSON.stringify(runs), "Private title")
        assert.deepStrictEqual(yield* read({ name: "system.runs", input: { app, failed: true }, principal }), {
          runs: []
        })
        assert.containsSubset(yield* read({ name: "system.apps", input: {}, principal }), {
          apps: [{ app, name: "Notes", status: "active", healthy: true }]
        })
        assert.containsSubset(yield* read({ name: "system.logs", input: { query: "status" }, principal }), {
          entries: [{ operation: "GET /status" }]
        })
        assert.containsSubset(yield* read({ name: "system.metrics", input: { panel: "workflows" }, principal }), {
          panel: "workflows"
        })
        assert.property(yield* read({ name: "system.storage", input: {}, principal }), "apps")
        assert.property(yield* read({ name: "system.backups", input: {}, principal }), "values")
      }).pipe(Effect.provide(systemReads(config).pipe(Layer.provide(local))))
    })))
})
