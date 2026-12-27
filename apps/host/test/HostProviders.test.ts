/**
 * Provider settings batches and recovery of an interrupted provider configuration.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { sha256Hex } from "@envoyos/crypto/Digest"
import type { ConfigurationRequest, HostProviders, ProviderResult } from "@envoyos/protocol/HostProviders"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, FileSystem, Layer } from "effect"
import { HttpClient } from "effect/http"
import { randomUUID } from "node:crypto"

import type { OperatorHost } from "../src/AppOperator.ts"
import { HostPrecondition } from "../src/HostError.ts"
import { recoverProviders, runConfiguration } from "../src/HostProviders.ts"
import { dockerScript, fakeDocker } from "./fixtures/Docker.ts"

layer(NodeServices.layer)("HostProviders", (it) => {
  it.effect("recovers an interrupted first configuration only until the host commits it", () =>
    Effect.gen(function*() {
      const files = new Map<string, string>()
      const candidate = "encrypted settings"
      const project = "os-recovery"
      const active = "/providers/settings.json"
      const pending = "configuration.pending"
      const journal = JSON.stringify({
        project,
        prior: null,
        reconcile: false,
        restart: false,
        edge: false,
        digest: sha256Hex(candidate)
      })
      const disk = FileSystem.layerNoop({
        exists: (path) => Effect.succeed(files.has(path)),
        readFileString: (path) => Effect.succeed(files.get(path)!),
        remove: (path) =>
          Effect.sync(() => {
            files.delete(path)
          })
      })

      files.set(pending, journal)
      files.set(active, candidate)
      yield* recoverProviders("os-other").pipe(
        Effect.provide(disk),
        expectFailure({ _tag: "RecoveryRefused", reason: "Mismatch" })
      )
      assert.isTrue(files.has(pending))
      yield* recoverProviders(project).pipe(Effect.provide(disk))
      assert.isFalse(files.has(active))
      assert.isFalse(files.has(pending))

      files.set(pending, journal)
      files.set(active, candidate)
      files.set("configuration.applied", candidate)
      yield* recoverProviders(project).pipe(Effect.provide(disk))
      assert.strictEqual(files.get(active), candidate)
      assert.isFalse(files.has(pending))
    }))

  it.effect("saves the providers that pass a batch with one restart and changes nothing when none passes", () =>
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const root = yield* fs.makeTempDirectoryScoped()
      yield* fs.makeDirectory(root + "/providers")
      const at = (path: string) => path.startsWith("/providers/") ? root + path : root + "/" + path
      const local = (path: string) => path.startsWith(root) || path.startsWith("/tmp") ? path : at(path)
      const disk = Layer.succeed(FileSystem.FileSystem, {
        ...fs,
        exists: (path) => fs.exists(local(path)),
        readFileString: (path) => fs.readFileString(local(path)),
        remove: (path, options) => fs.remove(local(path), options),
        open: (path, options) => fs.open(local(path), options),
        chmod: (path, mode) => fs.chmod(local(path), mode),
        rename: (from, to) => fs.rename(local(from), local(to))
      })

      const operation = randomUUID()
      const server = "c".repeat(64)
      const status: typeof HostProviders.Type = {
        revision: 0,
        r2: "environment",
        telegram: "environment",
        axiom: "environment"
      }
      const applied: typeof ProviderResult.Type = { provider: "axiom", status: "applied", message: "Axiom is ready." }
      const file = {
        encrypted: "sealed",
        key: "v1",
        storageFingerprint: "",
        storageOrigin: "",
        status: {
          ...status,
          revision: 1,
          axiom: "managed",
          history: [{ revision: 1, changes: [], restart: true, edge: false, provider: null, operation, at: 1 }]
        }
      }
      const directory = yield* dockerScript(`printf '%s\\n' "$*" >>"${root}/calls"
case "$*" in
  inspect*) echo false ;;
  *"ProviderProbe.js status") echo '${JSON.stringify(status)}' ;;
  *ProviderProbe.js) cat >"${root}/request"; cat "${root}/outcome" ;;
esac`)

      const host: OperatorHost = {
        issuer: "https://api.example.test",
        domain: "example.test",
        project: "os-batch",
        server,
        managed: true,
        request: () => Effect.die("unused"),
        edge: Effect.fail(new HostPrecondition({ message: "The edge is unavailable.", next: "" })),
        https: Effect.die("unused"),
        backup: Effect.die("unused"),
        postgres: Effect.die("unused")
      }
      const request: typeof ConfigurationRequest.Type = {
        action: "configuration",
        operation,
        approveRestart: true,
        edit: {
          action: "batch",
          revision: 0,
          changes: [
            { provider: "telegram", fields: { token: "1:a" } },
            {
              provider: "axiom",
              fields: { region: "r", logs: "l", traces: "t", metrics: "m", read: "x", ingest: "y" }
            }
          ]
        }
      }
      const seen: Array<ReadonlyArray<typeof ProviderResult.Type>> = []
      const run = runConfiguration(
        host,
        request,
        (_message, results) => Effect.sync(() => void (results && seen.push(results))),
        false
      ).pipe(
        Effect.provide(Layer.merge(disk, fakeDocker(directory))),
        Effect.provideService(HttpClient.HttpClient, HttpClient.make(() => Effect.die("unused")))
      )

      const failed = { ...applied, status: "failed", reason: "Rejected" }
      yield* fs.writeFileString(root + "/outcome", JSON.stringify({ results: [failed], file: null }))
      yield* run.pipe(expectFailure({ _tag: "HostUsage" }))
      assert.isFalse(yield* fs.exists(root + "/providers/settings.json"))
      assert.notInclude(yield* fs.readFileString(root + "/calls"), "restart " + server)

      yield* fs.writeFileString(root + "/outcome", JSON.stringify({ results: [applied], file }))
      assert.strictEqual(yield* run, "Saved 1 of 2 settings.")
      // The public address does not answer, so only Telegram is held back.
      assert.notInclude(yield* fs.readFileString(root + "/request"), "telegram")
      assert.deepStrictEqual(seen.at(-1)?.map(({ provider, reason }) => [provider, reason]), [
        ["axiom", undefined],
        ["telegram", "Route"]
      ])
      const calls = (yield* fs.readFileString(root + "/calls")).split("\n")
      assert.lengthOf(calls.filter((call) => call === "restart " + server), 1)
      assert.deepStrictEqual(JSON.parse(yield* fs.readFileString(root + "/providers/settings.json")), file)
      assert.isFalse(yield* fs.exists(root + "/configuration.pending"))
    }))
})
