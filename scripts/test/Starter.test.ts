import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { Effect, FileSystem, Path } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

it.effect(
  "creates only fresh standalone apps, previews without writing and refuses implicit publication",
  () =>
    Effect.gen(function*() {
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

      const preview = yield* spawner.string(create("journal", "--preview"))
      assert.include(preview, "journal/web/index.html")
      assert.deepStrictEqual(yield* fs.readDirectory(cwd), [])

      for (const args of [["console"], ["../escape"], ["journal", "--headless", "--system"]]) {
        assert.notStrictEqual(yield* spawner.exitCode(create(...args)), 0)
      }
      assert.deepStrictEqual(yield* fs.readDirectory(cwd), [])

      assert.strictEqual(yield* spawner.exitCode(create("journal", "--headless")), 0)
      const root = path.join(cwd, "journal")
      assert.isFalse(yield* fs.exists(path.join(root, "web")))
      assert.notInclude(yield* fs.readFileString(path.join(root, "package.json")), "react")

      const file = path.join(root, "app.ts")
      yield* fs.writeFileString(file, "keep")
      assert.notStrictEqual(yield* spawner.exitCode(create("journal")), 0)
      assert.strictEqual(yield* fs.readFileString(file), "keep")
      assert.notStrictEqual(yield* spawner.exitCode(command("app", "release")), 0)
    }).pipe(Effect.provide(NodeServices.layer))
)
