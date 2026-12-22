/**
 * Turn raw sampler files into per-container and per-database figures. Counters become deltas over the window.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"

const Count = Schema.FiniteFromString

const CgroupLine = Schema.Tuple([Count, Schema.String, Count, Count, Count, Count, Count, Count])

const DatabaseLine = Schema.Tuple([
  Schema.Literals(["statements", "connections"]),
  Count,
  Schema.String,
  Schema.String,
  Count,
  Count
])

const ProbeLine = Schema.Tuple([Schema.String, Count])

const CalibrationLine = Schema.Tuple([Count, Count, Count, Count])

/**
 * Raw text of one sample directory: `cgroups.txt`, `database.txt`, `probes.txt` and `calibration.txt`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface SampleFiles {
  readonly cgroups: string
  readonly database: string
  readonly probes: string
  readonly calibration: string
}

const lines = (text: string) =>
  text.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => line.split(" "))

const round = (x: number) => Math.round(x * 100) / 100

const mebibytes = (bytes: number) => round(bytes / 1048576)

/**
 * Nearest-rank percentile of a non-empty list.
 * @stability unstable
 * @category statistics
 * @since 0.0.1
 */
export const percentile = (values: ReadonlyArray<number>, q: number) => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.max(0, Math.ceil(sorted.length * q) - 1)]
}

const spread = (values: ReadonlyArray<number>) => ({
  min: Math.min(...values),
  p50: percentile(values, .5),
  max: Math.max(...values)
})

const groupBy = <A>(rows: ReadonlyArray<A>, key: (row: A) => string) => {
  const groups = new Map<string, Array<A>>()
  for (const row of rows) groups.set(key(row), [...groups.get(key(row)) ?? [], row])
  return groups
}

/**
 * A sample window has a container with fewer than two samples, or a cumulative counter that decreased.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class SampleWindowInvalid
  extends Schema.TaggedError<SampleWindowInvalid>("@envoyos/scripts/perf/SampleWindowInvalid")("SampleWindowInvalid", {
    message: Schema.String
  })
{}

const reset = "Missing samples or counter reset. Take the sample again without restarting the stack."

/**
 * Summarizes one sample window. Fails with `SampleWindowInvalid` when a container has fewer than two samples or any
 * cumulative counter decreases.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const summarize = Effect.fnUntraced(function*(files: SampleFiles) {
  const cgroups = yield* Schema.decodeUnknownEffect(Schema.Array(CgroupLine))(lines(files.cgroups))
  const database = yield* Schema.decodeUnknownEffect(Schema.Array(DatabaseLine))(lines(files.database))
  const probes = new Map(yield* Schema.decodeUnknownEffect(Schema.Array(ProbeLine))(lines(files.probes)))
  const [[first, probed, quiet, calls]] = yield* Schema.decodeUnknownEffect(Schema.NonEmptyArray(CalibrationLine))(
    lines(files.calibration)
  )

  // Core's own work over an equally long quiet interval is subtracted from the probed interval.
  const probeUsec = Math.max(0, (probed - first) - (quiet - probed)) / calls

  const containers = []
  for (const [name, rows] of groupBy(cgroups, (row) => row[1])) {
    const start = rows[0]
    const end = rows[rows.length - 1]
    const seconds = end[0] - start[0]
    const delta = (i: 2 | 6 | 7) => end[i] - start[i]
    if (seconds <= 0 || delta(2) < 0 || delta(6) < 0 || delta(7) < 0) {
      return yield* new SampleWindowInvalid({ message: reset })
    }

    const count = probes.get(name) ?? 0
    const core = name.endsWith("-server-1")
    containers.push({
      name: name.replace(/^eosperf[0-9]+-/, ""),
      seconds,
      cpuPercent: round(delta(2) / 10000 / seconds),
      ...core ?
        {
          probeCpuMs: round(probeUsec / 1000),
          cpuPercentExcludingProbes: round(Math.max(0, delta(2) - count * probeUsec) / 10000 / seconds)
        } :
        {},
      memoryCurrentMiB: spread(rows.map((row) => mebibytes(row[3]))),
      memoryPeakMiB: mebibytes(Math.max(...rows.map((row) => row[4]))),
      anonMiB: mebibytes(Math.max(...rows.map((row) => row[5]))),
      readMiB: mebibytes(delta(6)),
      writeMiB: mebibytes(delta(7)),
      probes: count
    })
  }

  const statements = database.filter((row) => row[0] === "statements")
  const firstStamp = Math.min(...statements.map((row) => row[1]))
  const roles = []
  for (const rows of groupBy(statements, (row) => row[2] + " " + row[3]).values()) {
    // A pair first seen after the window opened had no statements before it.
    const start = rows[0][1] === firstStamp ? rows[0] : undefined
    const end = rows[rows.length - 1]
    const calls = end[4] - (start?.[4] ?? 0)
    const execMs = end[5] - (start?.[5] ?? 0)
    if (calls < 0 || execMs < 0) return yield* new SampleWindowInvalid({ message: reset })

    roles.push({ database: end[2], role: end[3], calls, execMs: round(execMs) })
  }

  const connections = []
  for (const [name, rows] of groupBy(database.filter((row) => row[0] === "connections"), (row) => row[2])) {
    const active = rows.map((row) => row[5])
    connections.push({
      database: name,
      connections: spread(rows.map((row) => row[4])),
      active: { p50: percentile(active, .5), max: Math.max(...active) }
    })
  }

  return {
    containers,
    roles,
    connections,
    cpuPercent: round(containers.reduce((sum, container) => sum + container.cpuPercent, 0)),
    calls: roles.reduce((sum, role) => sum + role.calls, 0)
  }
})
