import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { Effect, FileSystem, Path, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

interface Snapshot {
  readonly id: string
  readonly time: string
  readonly tags: ReadonlyArray<string>
}

const hour = 3_600_000

// Restic writes local times with an offset. Each point is `hours` before now, written in UTC+05:30.
const point = (id: string, hours: number, coverage: "objects" | "incomplete"): Snapshot => {
  const local = new Date(Date.now() - hours * hour + 5.5 * hour).toISOString().slice(0, 19)

  return { id, time: local + ".123456789+05:30", tags: ["pg19", coverage] }
}

const forgotten = Effect.fnUntraced(function*(
  snapshots: ReadonlyArray<Snapshot>,
  kept: { readonly latest: string; readonly prior: string }
) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const file = path.join(yield* fs.makeTempDirectoryScoped({ prefix: "retention-" }), "snapshots.json")
  yield* fs.writeFileString(file, JSON.stringify(snapshots))

  const handle = yield* spawner.spawn(
    ChildProcess.make("jq", [
      "-r",
      "--arg",
      "latest",
      kept.latest,
      "--arg",
      "prior",
      kept.prior,
      "-f",
      path.resolve("infrastructure/maintenance/retention.jq"),
      file
    ])
  )
  const output = yield* handle.stdout.pipe(Stream.decodeText, Stream.mkString)

  assert.strictEqual(yield* handle.exitCode, 0)

  return output.split("\n").filter(Boolean).sort()
}, Effect.scoped)

it.effect("keeps 14 complete points even while incomplete retries pile up", () =>
  Effect.gen(function*() {
    const complete = Array.from({ length: 16 }, (_, day) => point("complete-" + day, 24 * day + 1, "objects"))
    const retries = Array.from({ length: 30 }, (_, attempt) => point("retry-" + attempt, attempt + 2, "incomplete"))

    const expired = yield* forgotten([...complete, ...retries], { latest: "complete-0", prior: "complete-15" })

    // The newest complete point is 1 hour old, so every retry behind it goes; days 14 and 15 fall outside the 14,
    // and day 15 stays as the rehearsed proof.
    assert.deepStrictEqual(expired, ["complete-14", ...retries.map((retry) => retry.id)].sort())
  }).pipe(Effect.provide(NodeServices.layer)))

it.effect("keeps an incomplete point newer than every complete one, and forgets points past 30 days", () =>
  Effect.gen(function*() {
    const expired = yield* forgotten([
      point("retry", 1, "incomplete"),
      point("recent", 30, "objects"),
      point("old", 24 * 31, "objects"),
      point("proof", 24 * 40, "objects")
    ], { latest: "recent", prior: "proof" })

    assert.deepStrictEqual(expired, ["old"])
  }).pipe(Effect.provide(NodeServices.layer)))
