/**
 * Summarize one idle or load sample directory written by `sample.sh` into `summary.json` beside the raw files.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { Effect, FileSystem, Schema } from "effect"

const Line = Schema.TupleWithRest(Schema.Tuple([Schema.FiniteFromString, Schema.String]), [Schema.FiniteFromString])

const number = (x: number) => Math.round(x * 100) / 100

const program = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const [dir, ...extra] = process.argv.slice(2)
  if (!dir || extra.length) return yield* Effect.fail("Expected one sample directory")

  const lines = Effect.fnUntraced(function*(file: string) {
    const text = yield* fs.readFileString(dir + "/" + file + ".txt")
    return text.trim().split("\n").filter(Boolean)
  })
  const probes = new Map(
    (yield* lines("probes")).map((line) => {
      const [name, n] = line.split(" ")
      return [name, Number(n)]
    })
  )
  const tables = Effect.fnUntraced(function*(file: "process" | "sql") {
    const rows = new Map<string, Array<ReadonlyArray<number>>>()
    for (const line of yield* lines(file)) {
      const [stamp, key, ...values] = yield* Schema.decodeUnknownEffect(Line)(line.split(/[ |]/))
      const group = rows.get(key) ?? []
      group.push([stamp, ...values])
      rows.set(key, group)
    }

    return yield* Effect.forEach(rows, ([key, group]) => {
      const first = group[0]
      const last = group[group.length - 1]
      const delta = (i: number) => last[i] - first[i]
      const seconds = delta(0)
      if (seconds <= 0 || delta(1) < 0) return Effect.fail("Missing samples or counter reset")

      const max = (i: number) => Math.max(...group.map((row) => row[i]))
      return Effect.succeed(
        file === "process" ?
          {
            name: key.replace(/^eosperf[0-9]+-/, ""),
            seconds,
            cpuPercent: number(delta(1) / 10000 / seconds),
            peakRssMiB: number(max(3) / 1024),
            peakAnonMiB: number(max(2) / 1048576),
            schedules: delta(4),
            readMiB: number(delta(5) / 1048576),
            writeMiB: number(delta(6) / 1048576),
            probes: probes.get(key) ?? 0
          } :
          {
            database: key.startsWith("app_") ? "app" : key,
            seconds,
            calls: delta(1),
            execMs: number(delta(2)),
            maxConnections: max(3),
            maxActive: max(4)
          }
      )
    })
  })

  const containers = yield* tables("process")
  const databases = yield* tables("sql")
  const summary = {
    containers,
    databases,
    cpuPercent: number(containers.reduce((n, c) => n + ("cpuPercent" in c ? c.cpuPercent : 0), 0)),
    calls: databases.reduce((n, d) => n + ("calls" in d ? d.calls : 0), 0)
  }
  yield* fs.writeFileString(dir + "/summary.json", JSON.stringify(summary, null, 2) + "\n")
})

program.pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain)
