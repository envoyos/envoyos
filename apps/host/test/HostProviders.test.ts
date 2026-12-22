/**
 * Recovery of an interrupted provider configuration.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, FileSystem } from "effect"

import { recoverProviders } from "../src/HostProviders.ts"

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
})
