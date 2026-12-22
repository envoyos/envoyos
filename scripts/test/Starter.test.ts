import { NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { Effect, FileSystem, Layer, Option, Path, Redacted, Stream } from "effect"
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

const profiles = [
  ["static", "--custom"],
  ["static", "--system"],
  ["data", "--custom"],
  ["data", "--system"],
  ["data", "--headless"],
  ["background", "--custom"],
  ["background", "--system"],
  ["background", "--headless"]
] as const

// A generated app installs from the registry. The check links each dependency to the workspace copy instead, and
// resolves `@envoyos/*` to its sources, so a template that drifts from the current packages fails here.
const linkDependencies = Effect.fnUntraced(function*(root: string) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const manifest = JSON.parse(yield* fs.readFileString(path.join(root, "package.json")))
  const names = Object.keys({ ...manifest.dependencies, ...manifest.devDependencies })

  yield* Effect.forEach(names, (name) =>
    Effect.gen(function*() {
      const candidates = name.startsWith("@envoyos/")
        ? [path.resolve("packages", name.slice("@envoyos/".length))]
        : ["", "apps/console", "apps/cli", "packages/react"].map((owner) => path.resolve(owner, "node_modules", name))
      const found = yield* Effect.findFirst(candidates, (candidate) => fs.exists(candidate))
      assert.isTrue(Option.isSome(found), "No workspace copy of " + name)

      const link = path.join(root, "node_modules", name)
      yield* fs.makeDirectory(path.dirname(link), { recursive: true })
      yield* fs.symlink(yield* fs.realPath(Option.getOrThrow(found)), link)
    }))

  yield* fs.writeFileString(
    path.join(root, "tsconfig.check.json"),
    JSON.stringify(
      { extends: "./tsconfig.json", compilerOptions: { customConditions: ["workspace-source"] } },
      null,
      2
    ) +
      "\n"
  )
  yield* fs.writeFileString(
    path.join(root, "vitest.check.config.mjs"),
    "export default { ssr: { resolve: { conditions: [\"workspace-source\", \"node\", \"development\"] } } }\n"
  )
})

const run = Effect.fnUntraced(function*(command: string, args: ReadonlyArray<string>, cwd: string) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const child = yield* spawner.spawn(ChildProcess.make(command, args, { cwd, stdin: "ignore" }))
  const [output, exitCode] = yield* Effect.all(
    [child.all.pipe(Stream.decodeText(), Stream.mkString), child.exitCode],
    { concurrency: "unbounded" }
  )

  return { output, exitCode }
}, Effect.scoped)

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

  it.effect("prints a failed command as one sentence with its exit code", () =>
    Effect.gen(function*() {
      const { cwd } = yield* fixture
      const cli = yield* Cli
      const failure = Effect.fnUntraced(function*(args: ReadonlyArray<string>) {
        const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
        const child = yield* spawner.spawn(ChildProcess.make("node", [cli.entry, ...args], { cwd, stdin: "ignore" }))
        const [stderr, exitCode] = yield* Effect.all(
          [child.stderr.pipe(Stream.decodeText(), Stream.mkString), child.exitCode],
          { concurrency: "unbounded" }
        )

        return { stderr: stderr.trimEnd(), exitCode }
      }, Effect.scoped)

      const usage = yield* failure(["create", "app", "console"])
      assert.strictEqual(usage.exitCode, 2)
      assert.match(usage.stderr, /^Use an unreserved application ID[^\n]*$/)
      for (const trace of ["(#", "at ", "file://"]) assert.notInclude(usage.stderr, trace)

      assert.include((yield* failure(["create", "app", "console", "--debug"])).stderr, "at ")

      const host = yield* failure(["service", "--once"])
      assert.notStrictEqual(host.exitCode, 0)
      // A host precondition prints its sentence, then the next step on its own line.
      assert.match(host.stderr, /^This directory is not an EnvoyOS installation\.\n[^\n]*envoyos install\.$/)
      assert.notInclude(host.stderr, "at ")
    }))

  it.effect(
    "generates every profile so that it type-checks, is formatted and passes its preview checks",
    () =>
      Effect.gen(function*() {
        const { fs, path, spawner } = yield* fixture
        const cli = yield* Cli
        // dprint skips research/, so the apps live in the system temp directory with the repository's config.
        const directory = yield* fs.makeTempDirectoryScoped({ prefix: "envoyos-starter-" })
        yield* fs.copyFile("dprint.json", path.join(directory, "dprint.json"))

        const results = yield* Effect.forEach(profiles, ([profile, mode]) =>
          Effect.gen(function*() {
            const cwd = path.join(directory, profile + mode)
            yield* fs.makeDirectory(cwd)
            const created = yield* spawner.exitCode(
              ChildProcess.make("node", [cli.entry, "create", "app", "notes", "--profile", profile, mode], {
                cwd,
                stdout: "ignore",
                stderr: "ignore"
              })
            )
            assert.strictEqual(created, 0, "create app notes --profile " + profile + " " + mode)

            const root = path.join(cwd, "notes")
            yield* linkDependencies(root)
            const tsc = path.resolve("node_modules/.bin/tsc")
            const vitest = path.resolve("node_modules/.bin/vitest")
            // The generated preview checks run in one profile. Every profile with a web half shares their templates.
            const checks = yield* Effect.all([
              run(tsc, ["--noEmit", "-p", "tsconfig.check.json"], root),
              ...profile === "data" && mode === "--system"
                ? [run(vitest, ["run", "--config", "vitest.check.config.mjs", "test/Preview.test.ts"], root)]
                : []
            ], { concurrency: "unbounded" })
            const failed = checks.filter(({ exitCode }) => exitCode !== 0)

            return {
              label: profile + " " + mode,
              exitCode: failed.length,
              output: failed.map(({ output }) => output).join("\n")
            }
          }), { concurrency: 4 })

        const format = yield* run(path.resolve("node_modules/.bin/dprint"), ["check", "--list-different"], directory)
        const failures = results.filter(({ exitCode }) => exitCode !== 0)
        assert.deepStrictEqual(
          { types: failures.map(({ label, output }) => label + "\n" + output), format: format.output },
          { types: [], format: "" }
        )
        assert.strictEqual(format.exitCode, 0)
      }),
    120_000
  )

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

      // A credential names the offending file. Every other refusal names the bundle directory.
      const invalid = { _tag: "HostStateInvalid", file: cwd }
      yield* fs.writeFileString(script, "process.env.DATABASE_URL")
      assert.containsSubset(yield* Effect.flip(staticFiles(cwd)), {
        _tag: "HostStateInvalid",
        file: "assets/index-abcdefgh.js"
      })

      yield* fs.remove(script)
      yield* fs.symlink(index, script)
      assert.containsSubset(yield* Effect.flip(staticFiles(cwd)), invalid)

      yield* fs.remove(script)
      yield* fs.writeFileString(cwd + "/assets/main.js", "export {}")
      assert.containsSubset(yield* Effect.flip(staticFiles(cwd)), invalid)

      yield* fs.remove(cwd + "/assets/main.js")
      yield* fs.truncate(index, 16777217)
      assert.containsSubset(yield* Effect.flip(staticFiles(cwd)), invalid)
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
      assert.strictEqual((yield* Effect.flip(localApplication(input, declaration("console"))))._tag, "DevSetupInvalid")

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
