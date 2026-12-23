/**
 * `envoyos create app` and the apps it generates for every profile and mode.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { Effect, FileSystem, Layer, Option, Path, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

import { Cli } from "../fixtures/Cli.ts"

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
  ["background", "--headless"],
  // Each cross-app example compiles, and the uses example's test runs against a fake Notes app.
  ["background", "--headless", "provides"],
  ["background", "--system", "uses"],
  ["background", "--headless", "subscribes"]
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
          ["utility", "--profile", "static", "--headless"],
          ["linked", "--example", "uses"],
          ["notes", "--profile", "background", "--example", "uses"]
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

  it.effect("names the manifest key that app build refused", () =>
    Effect.gen(function*() {
      const { fs, path, cwd } = yield* fixture
      const cli = yield* Cli
      yield* fs.writeFileString(
        path.join(cwd, "package.json"),
        JSON.stringify({
          name: "notes",
          version: "1.0.0",
          dependencies: { "@envoyos/sdk": "0.1.0" },
          scripts: { build: "true", check: "true" }
        })
      )
      yield* fs.writeFileString(path.join(cwd, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n")
      yield* fs.makeDirectory(path.join(cwd, "dist"))
      yield* fs.writeFileString(
        path.join(cwd, "dist/app.js"),
        "export const application = " + JSON.stringify({
          format: 1,
          id: "notes",
          profile: "static",
          name: "Notes",
          version: "1.0.0",
          surfaces: ["web"],
          capabilities: { required: [], optional: [] },
          tools: []
        }) + "\n"
      )

      const { output, exitCode } = yield* run("node", [cli.entry, "app", "build"], cwd)

      assert.notStrictEqual(exitCode, 0)
      assert.include(output, "dist/app.js does not export a valid application.")
      assert.include(output, "[\"tools\"]")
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

        const results = yield* Effect.forEach(profiles, ([profile, mode, example]) =>
          Effect.gen(function*() {
            const cwd = path.join(directory, profile + mode + (example ?? ""))
            // The uses and subscribes examples call an app named notes, so they cannot be it.
            const id = example === "uses" || example === "subscribes" ? "tasks" : "notes"
            const args = ["create", "app", id, "--profile", profile, mode, ...example ? ["--example", example] : []]
            yield* fs.makeDirectory(cwd)
            const created = yield* spawner.exitCode(
              ChildProcess.make("node", [cli.entry, ...args], { cwd, stdout: "ignore", stderr: "ignore" })
            )
            assert.strictEqual(created, 0, args.join(" "))

            const root = path.join(cwd, id)
            yield* linkDependencies(root)
            const tsc = path.resolve("node_modules/.bin/tsc")
            const vitest = path.resolve("node_modules/.bin/vitest")
            // The generated preview checks run in one profile. Every profile with a web half shares their templates.
            const checks = yield* Effect.all([
              run(tsc, ["--noEmit", "-p", "tsconfig.check.json"], root),
              ...profile === "data" && mode === "--system"
                ? [run(vitest, ["run", "--config", "vitest.check.config.mjs", "test/Preview.test.ts"], root)]
                : [],
              ...example === "uses"
                ? [run(vitest, ["run", "--config", "vitest.check.config.mjs", "test/Linked.test.ts"], root)]
                : []
            ], { concurrency: "unbounded" })
            const failed = checks.filter(({ exitCode }) => exitCode !== 0)

            return {
              label: args.join(" "),
              exitCode: failed.length,
              output: failed.map(({ output }) => output).join("\n")
            }
          }), { concurrency: 4 })

        const format = yield* run(path.resolve("node_modules/.bin/dprint"), ["check", "--list-different"], directory)
        const failures = results.filter(({ exitCode }) => exitCode !== 0)
        // A cold plugin cache makes dprint report its downloads, so only a failed check's output counts.
        assert.deepStrictEqual(
          {
            types: failures.map(({ label, output }) => label + "\n" + output),
            format: format.exitCode === 0 ? "" : format.output
          },
          { types: [], format: "" }
        )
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
      const manifest = yield* fs.readFileString(path.join(root, "app.ts"))
      assert.include(manifest, "jobs.run")
      assert.include(manifest, "\"search_notes\"")
      assert.notInclude(yield* fs.readFileString(path.join(root, "package.json")), "react")

      const file = path.join(root, "app.ts")
      yield* fs.writeFileString(file, "keep")
      assert.notStrictEqual(yield* spawner.exitCode(create("notes")), 0)
      assert.strictEqual(yield* fs.readFileString(file), "keep")
      assert.notStrictEqual(yield* spawner.exitCode(command("app", "release")), 0)
    }))
})
