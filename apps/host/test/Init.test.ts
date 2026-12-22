/**
 * The owner choices `envoyos init` collects before it creates installation state.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { Effect, FileSystem, Layer, Path, Redacted } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { generateKeyPairSync } from "node:crypto"

import { Cli } from "../../cli/test/fixtures/Cli.ts"
import { readEnvironment } from "../src/Environment.ts"
import { defaultChannel } from "../src/Init.ts"

layer(Layer.merge(Cli.layer, NodeServices.layer), { concurrent: true })("Init", (it) => {
  // Init reads the build version when a command runs, so an alpha build can still load every command.
  it.effect("defaults the channel of an alpha build to stable", () =>
    Effect.gen(function*() {
      const global = globalThis as { __CLI_VERSION__?: string }
      yield* Effect.acquireRelease(
        Effect.sync(() => (global.__CLI_VERSION__ = "0.0.2-alpha.1")),
        () => Effect.sync(() => delete global.__CLI_VERSION__)
      )

      assert.strictEqual(defaultChannel(), "stable")
    }))

  it.effect("rejects obsolete app selection and preserves a configured installation", () =>
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner

      yield* fs.makeDirectory("research/scratchpad", { recursive: true })
      const root = yield* fs.makeTempDirectoryScoped({ directory: "research/scratchpad", prefix: "init-" })
      const cwd = path.join(root, "host")
      yield* fs.makeDirectory(cwd)
      const pem = generateKeyPairSync("ed25519").publicKey.export({ format: "pem", type: "spki" }).toString()
      yield* fs.writeFileString(path.join(root, "publisher.pem"), pem)

      const { entry } = yield* Cli
      const init = (apps?: string) => spawner.exitCode(ChildProcess.make("node", [
        entry,
        "init",
        "--non-interactive",
        "--channel",
        "rc",
        "--key",
        "../publisher.pem",
        "--feed",
        "https://example.org/channels",
        "--domain",
        "example.org",
        "--home-subdomain",
        "--routing",
        "wildcard",
        "--name",
        "Studio #1",
        ...(apps ? ["--apps", apps] : [])
      ], { cwd, stdin: "ignore" }))

      assert.notStrictEqual(yield* init("sample,sample"), 0)
      assert.deepStrictEqual(yield* fs.readDirectory(cwd), [])
      assert.strictEqual(yield* init(), 0)

      const values = Redacted.value(yield* readEnvironment(cwd))
      assert.strictEqual(values.OS_UPDATE_CHANNEL, "rc")
      assert.isUndefined(values.OS_APPS)
      assert.isUndefined(values.OWNER_SETUP_MODE)
      assert.strictEqual(values.OS_NAME, "Studio #1")
      assert.strictEqual(values.OS_HOME_SUBDOMAIN, "home")
      assert.strictEqual(values.OS_ROUTING, "wildcard")
      assert.strictEqual(yield* fs.readFileString(path.join(cwd, "publisher.pem")), pem)
      assert.notStrictEqual(yield* init(), 0)
      assert.deepStrictEqual(Redacted.value(yield* readEnvironment(cwd)), values)
    }))
})
