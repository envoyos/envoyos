import { assert, it } from "@effect/vitest"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect } from "effect"

import { summarize } from "../perf/Summary.ts"

const quiet = {
  probes: "eosperf1-server-1 2\n",
  calibration: "1000 21000 22000 20\n",
  database: ""
}

it.effect("refuses a window whose CPU counter went backwards", () =>
  Effect.gen(function*() {
    const cgroups = "100 eosperf1-server-1 5000 10 20 5 0 0\n105 eosperf1-server-1 4000 10 20 5 0 0\n"

    yield* summarize({ ...quiet, cgroups }).pipe(expectFailure("Missing samples or counter reset"))
  }))

it.effect("reports connections as nearest-rank spread and statements as deltas per role", () =>
  Effect.gen(function*() {
    const cgroups =
      "100 eosperf1-server-1 0 1048576 2097152 0 0 0\n110 eosperf1-server-1 100000 1048576 2097152 0 0 0\n"
    const database = [
      "statements 100 workspace runtime 10 1.5",
      "connections 100 workspace - 2 0",
      "connections 105 workspace - 8 3",
      "connections 110 workspace - 3 1",
      "statements 115 workspace runtime 40 3.5",
      "statements 115 engine engine 7 0.25",
      "connections 115 workspace - 1 0"
    ].join("\n")

    const summary = yield* summarize({ ...quiet, cgroups, database })

    assert.deepStrictEqual(summary.connections, [
      { database: "workspace", connections: { min: 1, p50: 2, max: 8 }, active: { p50: 0, max: 3 } }
    ])
    assert.deepStrictEqual(summary.roles, [
      { database: "workspace", role: "runtime", calls: 30, execMs: 2 },
      { database: "engine", role: "engine", calls: 7, execMs: 0.25 }
    ])
    assert.strictEqual(summary.containers[0].probeCpuMs, 0.95)
    assert.strictEqual(summary.containers[0].cpuPercentExcludingProbes, 0.98)
  }))
