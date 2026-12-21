import { NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { Effect, FileSystem, Layer, Path, Redacted } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

import { staticFiles } from "../../apps/host/src/StaticBundle.ts"
import { localApplication } from "../dev/Applications.ts"
import { overlay } from "../dev/Live.ts"
import { Cli } from "./fixtures/Cli.ts"

const fixture = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const cli = yield* Cli
  const directory = "research/scratchpad"
  yield* fs.makeDirectory(directory, { recursive: true })
  const cwd = yield* fs.makeTempDirectoryScoped({ directory, prefix: "starter-" })
  const command = (...args: Array<string>) => ChildProcess.make("node", [cli.entry, ...args], { cwd, stderr: "ignore" })
  const create = (...args: Array<string>) => command("create", "app", ...args)

  return { fs, path, spawner, cwd, command, create }
})

layer(Layer.merge(Cli.layer, NodeServices.layer))("Starter", (it) => {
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
    }))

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
    }))

  it.effect("only accepts bounded public assets without links or server credentials", () =>
    Effect.gen(function*() {
      const { cwd, fs } = yield* fixture
      const index = cwd + "/index.html"
      yield* fs.writeFileString(index, "<main>Utility</main>")
      yield* fs.makeDirectory(cwd + "/assets")
      const script = cwd + "/assets/index-abcdefgh.js"
      yield* fs.writeFileString(script, "export {}")
      assert.strictEqual((yield* staticFiles(cwd)).length, 2)

      const invalid = "Expected index.html and hashed files in assets/ only, up to 128 files and 16 MiB."
      yield* fs.writeFileString(script, "process.env.DATABASE_URL")
      assert.strictEqual(yield* Effect.flip(staticFiles(cwd)), "Remove server credentials from the public bundle.")

      yield* fs.remove(script)
      yield* fs.symlink(index, script)
      assert.strictEqual(yield* Effect.flip(staticFiles(cwd)), invalid)

      yield* fs.remove(script)
      yield* fs.writeFileString(cwd + "/assets/main.js", "export {}")
      assert.strictEqual(yield* Effect.flip(staticFiles(cwd)), invalid)

      yield* fs.remove(cwd + "/assets/main.js")
      yield* fs.truncate(index, 16777217)
      assert.strictEqual(yield* Effect.flip(staticFiles(cwd)), invalid)
    }))

  it.effect("keeps app data across rebuilds without sharing migration credentials with Vite or the app", () =>
    Effect.gen(function*() {
      const { cwd } = yield* fixture
      const input = {
        root: cwd,
        tag: "demo",
        image: "sha256:" + "a".repeat(64),
        port: "22000",
        vault: Redacted.make("test")
      }
      const declaration = (id: string) => JSON.stringify({
        application: {
          format: 1,
          id,
          name: "Journal",
          profile: "data",
          description: "Private notes",
          version: "1.0.0",
          surfaces: ["web", "api"],
          capabilities: { required: ["entries.read"], optional: [] },
          database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true }
        }
      })
      const first = yield* localApplication(input, declaration("journal"))
      const rebuilt = yield* localApplication({ ...input, image: "sha256:" + "b".repeat(64) }, declaration("journal"))
      const other = yield* localApplication(input, declaration("notes"))

      assert.strictEqual(first.id, rebuilt.id)
      assert.strictEqual(Redacted.value(first.password), Redacted.value(rebuilt.password))
      assert.notStrictEqual(other.id, first.id)
      assert.notStrictEqual(Redacted.value(other.password), Redacted.value(first.password))
      assert.strictEqual(
        yield* Effect.flip(localApplication(input, declaration("console"))),
        "Invalid SDK declaration in " + cwd
      )

      const compose = yield* overlay("workspace-test", [first, other], input.port, false)
      const { services } = JSON.parse(compose)
      assert.notInclude(compose, Redacted.value(first.migrator))
      assert.notInclude(compose, "ENVOYOS_DEV_SEED")
      const runtime = services["app-journal"].environment
      assert.equal(runtime.DATABASE_POOL_MAX, "3")
      assert.equal(runtime.ENVOYOS_TRANSPORT, "private")
      assert.equal(runtime.ENVOYOS_ORIGIN, "https://journal.os.localhost:22000")
      assert.include(runtime.DATABASE_URL, Redacted.value(first.password))
      delete services["app-journal"]
      assert.notInclude(JSON.stringify(services), Redacted.value(first.credential))
      assert.notInclude(JSON.stringify(services), Redacted.value(first.password))
    }))
})
