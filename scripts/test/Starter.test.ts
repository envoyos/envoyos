import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { Effect, FileSystem, Path } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

const fixture = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const cli = path.resolve("apps/cli/src/Main.ts")
  const directory = "research/scratchpad"
  yield* fs.makeDirectory(directory, { recursive: true })
  const cwd = yield* fs.makeTempDirectoryScoped({ directory, prefix: "starter-" })
  const command = (...args: Array<string>) =>
    ChildProcess.make("node", ["--conditions=workspace-source", cli, ...args], { cwd, stderr: "ignore" })
  const create = (...args: Array<string>) => command("create", "app", ...args)

  return { fs, path, spawner, cwd, command, create }
})

it.effect("previews without writing and rejects invalid app requests", () =>
  Effect.gen(function*() {
    const { fs, spawner, cwd, create } = yield* fixture
    const preview = yield* spawner.string(create("journal", "--preview"))
    assert.include(preview, "journal/web/index.html")
    assert.deepStrictEqual(yield* fs.readDirectory(cwd), [])

    const invalid = yield* Effect.forEach(
      [["console"], ["../escape"], ["journal", "--headless", "--system"]],
      (args) => spawner.exitCode(create(...args)),
      { concurrency: 3 }
    )
    for (const code of invalid) assert.notStrictEqual(code, 0)
    assert.deepStrictEqual(yield* fs.readDirectory(cwd), [])
  }).pipe(Effect.provide(NodeServices.layer)))

it.effect("creates a headless app without overwriting files or publishing implicitly", () =>
  Effect.gen(function*() {
    const { fs, path, spawner, cwd, command, create } = yield* fixture
    assert.strictEqual(yield* spawner.exitCode(create("journal", "--headless")), 0)
    const root = path.join(cwd, "journal")
    assert.isFalse(yield* fs.exists(path.join(root, "web")))
    assert.isTrue(yield* fs.exists(path.join(root, "server", "Automation.ts")))
    assert.include(yield* fs.readFileString(path.join(root, "app.ts")), "events.receive")
    assert.notInclude(yield* fs.readFileString(path.join(root, "package.json")), "react")

    const file = path.join(root, "app.ts")
    yield* fs.writeFileString(file, "keep")
    assert.notStrictEqual(yield* spawner.exitCode(create("journal")), 0)
    assert.strictEqual(yield* fs.readFileString(file), "keep")
    assert.notStrictEqual(yield* spawner.exitCode(command("app", "release")), 0)
  }).pipe(Effect.provide(NodeServices.layer)))
