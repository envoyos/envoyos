/**
 * Tests origin resolution, sign-out and keychain reads for remote CLI commands.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, it, vi } from "@effect/vitest"
import { resolveBranding } from "@envoyos/protocol/Branding"
import { documentFor } from "@envoyos/protocol/Metadata"
import { ConfigProvider, Effect, Layer, Result, Sink, Stream } from "effect"
import { ChildProcessSpawner } from "effect/process"

import { WorkerConfig } from "../../../worker/src/config/WorkerConfig.ts"
import { hosts } from "../../../worker/src/Pairing.ts"
import { apiOrigin, resolveOrigin } from "../../src/Contexts.ts"
import { remote } from "../../src/Remote.ts"

it.effect("checks the sibling API for a Home subdomain and preserves installations rooted at home", () =>
  Effect.gen(function*() {
    for (const settings of [
      { OS_DOMAIN: "example.org", OS_HOME_SUBDOMAIN: "home" },
      { OS_DOMAIN: "home.example.org", OS_HOME_SUBDOMAIN: "" }
    ]) {
      const installation = Result.getOrThrow(resolveBranding(settings, ":8443"))
      const environment = ConfigProvider.layer(ConfigProvider.fromUnknown({ ...settings, HTTPS_PORT: "8443" }))
      const configured = yield* resolveOrigin("", "").pipe(Effect.provide(environment))
      const worker = WorkerConfig.layer.pipe(
        Layer.provide(
          ConfigProvider.layer(
            ConfigProvider.fromUnknown({ ...settings, HTTPS_PORT: "8443", WORKER_FILE: "/worker.json" })
          )
        )
      )
      assert.deepStrictEqual(yield* hosts.pipe(Effect.provide(worker)), {
        auth: configured + "/identity/",
        server: installation.origins.api + "/worker/"
      })
      assert.strictEqual(configured, "https://home.example.org:8443")
      const html = documentFor("<head></head>", installation, "home")
      assert.strictEqual(apiOrigin(configured, html), installation.origins.api)
    }
  }).pipe(Effect.provide(NodeServices.layer)))

// Answer the keychain tool without touching the real keychain, and record what the CLI asked it to do.
const keychain = (calls: Array<string>) =>
  ChildProcessSpawner.make((command) => {
    const operation = command._tag === "StandardCommand" ? String(command.args[0]) : command._tag
    const reading = operation === "find-generic-password" || operation === "lookup"
    calls.push(operation)

    return Effect.succeed(ChildProcessSpawner.makeHandle({
      pid: ChildProcessSpawner.ProcessId(1),
      exitCode: Effect.succeed(ChildProcessSpawner.ExitCode(0)),
      exitStatus: Effect.succeed({ _tag: "Exited", code: ChildProcessSpawner.ExitCode(0) }),
      isRunning: Effect.succeed(false),
      kill: () => Effect.void,
      stdin: Sink.drain,
      stdout: reading ? Stream.make(new TextEncoder().encode("t".repeat(43))) : Stream.empty,
      stderr: Stream.empty,
      all: Stream.empty,
      getInputFd: () => Sink.drain,
      getOutputFd: () => Stream.empty,
      unref: Effect.succeed(Effect.void)
    }))
  })

it.effect("logout removes the local credential when the server answers 401", () =>
  Effect.gen(function*() {
    const calls: Array<string> = []
    // oxlint-disable-next-line landmines/no-test-doubles -- Remote calls the global fetch, so the network is the only seam.
    vi.stubGlobal("fetch", () => Promise.resolve(Response.json({ _tag: "Unauthorized" }, { status: 401 })))

    const api = yield* remote("", "https://example.test")
    const result = yield* api.logout.pipe(
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, keychain(calls)),
      Effect.ensuring(Effect.sync(() => vi.unstubAllGlobals()))
    )

    assert.deepStrictEqual(result, {
      removed: true,
      note: "Removed the local credential. The server had already revoked it."
    })
    assert.strictEqual(calls.filter((call) => call === "delete-generic-password" || call === "clear").length, 1)
  }).pipe(Effect.provide(NodeServices.layer)))

it.effect("reads the keychain once per command and rejects an answer for another command", () =>
  Effect.gen(function*() {
    const calls: Array<string> = []
    // oxlint-disable-next-line landmines/no-test-doubles -- Remote calls the global fetch, so the network is the only seam.
    vi.stubGlobal("fetch", () => Promise.resolve(Response.json({ command: "whoami", data: {} })))

    const api = yield* remote("", "https://example.test")
    const failure = yield* Effect.gen(function*() {
      yield* Effect.ignore(api.read("whoami"))
      yield* Effect.ignore(api.read("whoami"))

      // The answer belongs to another command, so it cannot stand in for the client list.
      return yield* Effect.flip(api.read("clients"))
    }).pipe(
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, keychain(calls)),
      Effect.ensuring(Effect.sync(() => vi.unstubAllGlobals()))
    )

    assert.strictEqual(failure._tag, "CliUnavailable")
    assert.strictEqual(calls.filter((call) => call === "find-generic-password" || call === "lookup").length, 1)
  }).pipe(Effect.provide(NodeServices.layer)))
