/**
 * CI latency budgets for successful pushes to the main branch.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Console, DateTime, Effect, FileSystem, Schema, Stream } from "effect"
import { Command } from "effect/cli"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

const Run = Schema.Struct({
  id: Schema.Int,
  head_sha: Schema.String,
  run_started_at: Schema.DateTimeUtcFromString,
  updated_at: Schema.DateTimeUtcFromString
})
const Job = Schema.Struct({
  name: Schema.String,
  labels: Schema.Array(Schema.String),
  created_at: Schema.DateTimeUtcFromString,
  started_at: Schema.DateTimeUtcFromString,
  completed_at: Schema.DateTimeUtcFromString,
  steps: Schema.Array(Schema.Struct({
    name: Schema.String,
    started_at: Schema.NullOr(Schema.DateTimeUtcFromString),
    completed_at: Schema.NullOr(Schema.DateTimeUtcFromString)
  }))
})
const decodeRuns = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Array(Run)))
const decodeJobs = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.NonEmptyArray(Job)))

class TimingsFailed extends Schema.TaggedError<TimingsFailed>("@envoyos/scripts/ci/TimingsFailed")("TimingsFailed", {
  message: Schema.String,
  exceeded: Schema.Array(Schema.String)
}) {}

const Limit = Schema.Struct({ p50: Schema.Number, p95: Schema.Number })

/**
 * Seconds that the median and the 95th percentile may reach, for the whole run and for each job.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export const Budget = Schema.Struct({
  source: Schema.String,
  wall: Limit,
  jobs: Schema.Record(Schema.String, Limit)
})

/**
 * Decoded contents of `scripts/ci/budget.json`.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Budget = typeof Budget.Type

const budgetFile = "scripts/ci/budget.json"
const decodeBudget = Schema.decodeUnknownEffect(Schema.fromJsonString(Budget))

const api = Effect.fn("Timings.api")(function*(path: string, query: string) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const child = yield* spawner.spawn(
    ChildProcess.make("gh", ["api", "repos/{owner}/{repo}/actions/" + path, "--jq", query], {
      stderr: "inherit"
    })
  )
  let remaining = 16 * 1024 * 1024
  const output = yield* child.stdout.pipe(
    Stream.mapEffect((chunk) => {
      remaining -= chunk.byteLength
      return remaining < 0
        ? Effect.fail(new TimingsFailed({ message: "GitHub response exceeded 16 MiB", exceeded: [] }))
        : Effect.succeed(chunk)
    }),
    Stream.decodeText(),
    Stream.mkString
  )
  const code = yield* child.exitCode
  if (code !== 0) return yield* new TimingsFailed({ message: "gh api exited with code " + code, exceeded: [] })
  return output
}, Effect.scoped)

const seconds = (from: DateTime.Utc, to: DateTime.Utc) =>
  Math.max(0, DateTime.toEpochMillis(to) - DateTime.toEpochMillis(from)) / 1000

const measure = (job: typeof Job.Type) => {
  let setup = 0
  let work = 0
  let cache = "unknown"
  for (const step of job.steps) {
    if (step.started_at === null || step.completed_at === null || /^(Post |Complete job)/i.test(step.name)) continue
    const duration = seconds(step.started_at, step.completed_at)
    if (/^(Set up job|Run actions\/checkout|Run \.\/\.github\/actions\/setup)/i.test(step.name)) setup += duration
    else work += duration
    // Each job names its first step after the pnpm store state, for example "Run the database tests (warm)".
    const state = /\((warm|cold)\)$/.exec(step.name)
    if (state) cache = state[1]
  }
  return {
    name: job.name,
    runner: job.labels.join(","),
    cache,
    wait: seconds(job.created_at, job.started_at),
    setup,
    work,
    total: seconds(job.created_at, job.completed_at)
  }
}

/**
 * Nearest-rank percentiles of a non-empty sample, matching Faster CI so the scheduled report and local investigation
 * agree.
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const summarize = (values: ReadonlyArray<number>) => {
  const sorted = [...values].sort((a, b) => a - b)
  return {
    min: sorted[0],
    p50: sorted[Math.floor(sorted.length * 0.5)],
    p95: sorted[Math.floor(sorted.length * 0.95)],
    max: sorted[sorted.length - 1]
  }
}

type Percentiles = { readonly p50: number; readonly p95: number }

/**
 * Lists every percentile above its budget. Jobs without a budget, such as those of an older workflow layout, are
 * reported but not checked.
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const overBudget = (
  budget: Budget,
  measured: {
    readonly wall: Percentiles
    readonly jobs: ReadonlyArray<{ readonly name: string; readonly total: Percentiles }>
  }
): Array<string> => {
  const over = (name: string, actual: Percentiles, limit: Percentiles) =>
    (["p50", "p95"] as const).flatMap((key) =>
      actual[key] > limit[key] ? [`${name} ${key} ${actual[key]}s exceeds ${limit[key]}s`] : []
    )
  return [
    ...over("wall", measured.wall, budget.wall),
    ...measured.jobs.flatMap((job) => {
      const limit = budget.jobs[job.name]
      return limit === undefined ? [] : over(job.name, job.total, limit)
    })
  ]
}

const sample = Effect.fn("Timings.sample")(function*(run: typeof Run.Type) {
  const jobs = yield* decodeJobs(
    yield* api(
      `runs/${run.id}/jobs?per_page=100`,
      "[.jobs[] | select(.conclusion == \"success\")]"
    )
  )
  const last = jobs.reduce((a, b) =>
    DateTime.toEpochMillis(a.completed_at) > DateTime.toEpochMillis(b.completed_at) ? a : b
  )
  return { wall: seconds(run.run_started_at, run.updated_at), last: last.name, jobs: jobs.map(measure) }
})

const runTimings = Effect.fn("Timings.run")(function*() {
  const fs = yield* FileSystem.FileSystem
  const budget = yield* decodeBudget(yield* fs.readFileString(budgetFile))
  const runs: Array<typeof Run.Type> = []
  for (const page of [1, 2]) {
    const batch = yield* decodeRuns(
      yield* api(
        `workflows/ci.yml/runs?event=push&status=success&branch=main&per_page=100&page=${page}`,
        ".workflow_runs"
      )
    )
    runs.push(...batch.slice(0, 150 - runs.length))
    if (batch.length < 100) break
  }
  if (runs.length === 0) return yield* Console.log("Baseline unavailable. No successful CI pushes to main.")

  const samples = yield* Effect.forEach(runs, sample, { concurrency: 4 })
  const wall = summarize(samples.map((row) => row.wall))
  const jobs = samples.flatMap((row) => row.jobs)
  const report = {
    count: samples.length,
    oldest: runs.at(-1)?.head_sha,
    newest: runs[0].head_sha,
    wall,
    jobs: Array.from(new Set(jobs.map((row) => row.name)), (name) => {
      const rows = jobs.filter((row) => row.name === name)
      return {
        name,
        runners: Array.from(new Set(rows.map((row) => row.runner))),
        cold: rows.filter((row) => row.cache === "cold").length,
        warm: rows.filter((row) => row.cache === "warm").length,
        wait: summarize(rows.map((row) => row.wait)),
        setup: summarize(rows.map((row) => row.setup)),
        work: summarize(rows.map((row) => row.work)),
        total: summarize(rows.map((row) => row.total)),
        lastToFinish: samples.filter((row) => row.last === name).length
      }
    })
  }
  yield* Console.log(JSON.stringify(report, null, 2))
  const exceeded = overBudget(budget, report)
  if (exceeded.length > 0) {
    return yield* new TimingsFailed({
      message: "CI exceeded the time budget in " + budgetFile + ": " + exceeded.join("; "),
      exceeded
    })
  }
})

/**
 * Reports up to 150 successful runs and fails if the run or any job exceeds the p50 or p95 in `scripts/ci/budget.json`.
 *
 * @stability unstable
 * @category commands
 * @since 0.0.1
 */
export const timings = Command.make("ci-timings").pipe(
  Command.withDescription("Measure successful main builds against the CI time budget"),
  Command.withHandler(() => runTimings())
)
