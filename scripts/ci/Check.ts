/**
 * Runs the workspace checks at once and reports every failure, not only the first.
 * @stability unstable
 * @since 0.0.1
 */
import { Clock, Console, Data, Effect, Stream } from "effect"
import { Command } from "effect/cli"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

// Lanes run concurrently and the steps of one lane in order. Only `api` reads another step's output: the
// declarations that `typecheck` builds.
const lanes = [
  ["release:check"],
  ["format:check"],
  ["lint"],
  ["typecheck", "api"],
  ["circular"],
  ["conventions"],
  ["topology:check"],
  ["manifest:schema:check"],
  ["test"]
] as const

class CheckFailed extends Data.TaggedError("CheckFailed")<{ readonly steps: ReadonlyArray<string> }> {
  override get message() {
    return "Failed: " + this.steps.join(", ")
  }
}

// Output is printed whole when a step ends, so concurrent steps never interleave their lines.
const run = Effect.fnUntraced(function*(step: string) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const started = yield* Clock.currentTimeMillis
  const child = yield* spawner.spawn(ChildProcess.make("pnpm", ["run", "--silent", step], { stdin: "ignore" }))
  const [output, exitCode] = yield* Effect.all(
    [child.all.pipe(Stream.decodeText(), Stream.mkString), child.exitCode],
    { concurrency: "unbounded" }
  )
  const seconds = ((yield* Clock.currentTimeMillis) - started) / 1000
  const passed = exitCode === 0

  yield* Console.log((passed ? "passed " : "FAILED ") + step + " in " + seconds.toFixed(1) + " s")
  if (!passed && output.trim()) yield* Console.log(output.trimEnd() + "\n")

  return { step, passed }
}, Effect.scoped)

// A lane stops at its first failure: the later steps would read missing output.
const runLane = Effect.fnUntraced(function*(lane: ReadonlyArray<string>) {
  const results: Array<{ readonly step: string; readonly passed: boolean }> = []
  for (const [index, step] of lane.entries()) {
    const result = yield* run(step)
    results.push(result)
    if (result.passed) continue
    for (const skipped of lane.slice(index + 1)) yield* Console.log("skipped " + skipped + " after " + step + " failed")
    break
  }
  return results
})

/**
 * Runs every check concurrently and fails with `CheckFailed` naming each one that failed.
 *
 * @stability unstable
 * @category commands
 * @since 0.0.1
 */
export const check = Command.make("check").pipe(
  Command.withDescription(
    "Run the format, lint, type, API, import, convention, release, stack, manifest schema and test checks at once"
  ),
  Command.withHandler(() =>
    Effect.gen(function*() {
      const results = (yield* Effect.forEach(lanes, runLane, { concurrency: "unbounded" })).flat()
      const failed = results.filter((result) => !result.passed).map((result) => result.step)

      if (failed.length > 0) return yield* new CheckFailed({ steps: failed })
    })
  )
)
