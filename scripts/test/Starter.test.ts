import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { Effect, FileSystem, Path } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

import { staticFiles } from "../host/StaticBundle.ts"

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
    const preview = yield* spawner.string(create("notes", "--preview"))
    assert.include(preview, "notes/web/index.html")
    assert.deepStrictEqual(yield* fs.readDirectory(cwd), [])

    const invalid = yield* Effect.forEach(
      [
        ["console"],
        ["../escape"],
        ["notes", "--headless", "--system"],
        ["utility", "--profile", "static", "--headless"]
      ],
      (args) => spawner.exitCode(create(...args)),
      { concurrency: 3 }
    )
    for (const code of invalid) assert.notStrictEqual(code, 0)
    assert.deepStrictEqual(yield* fs.readDirectory(cwd), [])
  }).pipe(Effect.provide(NodeServices.layer)))

it.effect("creates a headless app without overwriting files or publishing implicitly", () =>
  Effect.gen(function*() {
    const { fs, path, spawner, cwd, command, create } = yield* fixture
    assert.strictEqual(yield* spawner.exitCode(create("notes", "--profile", "background", "--headless")), 0)
    const root = path.join(cwd, "notes")
    assert.isFalse(yield* fs.exists(path.join(root, "web")))
    assert.isTrue(yield* fs.exists(path.join(root, "server", "Automation.ts")))
    assert.include(yield* fs.readFileString(path.join(root, "app.ts")), "jobs.run")
    assert.notInclude(yield* fs.readFileString(path.join(root, "package.json")), "react")

    const file = path.join(root, "app.ts")
    yield* fs.writeFileString(file, "keep")
    assert.notStrictEqual(yield* spawner.exitCode(create("notes")), 0)
    assert.strictEqual(yield* fs.readFileString(file), "keep")
    assert.notStrictEqual(yield* spawner.exitCode(command("app", "release")), 0)
  }).pipe(Effect.provide(NodeServices.layer)))

it.effect("only accepts bounded public assets without links or server credentials", () =>
  Effect.gen(function*() {
    const { cwd, fs } = yield* fixture
    const index = cwd + "/index.html"
    yield* fs.writeFileString(index, "<main>Utility</main>")
    yield* fs.makeDirectory(cwd + "/assets")
    const script = cwd + "/assets/index-abcdefgh.js"
    yield* fs.writeFileString(script, "export {}")
    assert.strictEqual((yield* staticFiles(cwd)).length, 2)
    yield* fs.writeFileString(script, "process.env.DATABASE_URL")
    assert.isTrue(yield* Effect.isFailure(staticFiles(cwd)))
    yield* fs.remove(script)
    yield* fs.symlink(index, script)
    assert.isTrue(yield* Effect.isFailure(staticFiles(cwd)))
    yield* fs.remove(script)
    yield* fs.writeFileString(cwd + "/assets/main.js", "export {}")
    assert.isTrue(yield* Effect.isFailure(staticFiles(cwd)))
    yield* fs.remove(cwd + "/assets/main.js")
    yield* fs.truncate(index, 16777217)
    assert.isTrue(yield* Effect.isFailure(staticFiles(cwd)))
  }).pipe(Effect.provide(NodeServices.layer)))
