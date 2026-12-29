/**
 * Tests the bucket check that the setup runs inside a server whose own storage is already open.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { expectFailure } from "@envoyos/testing/Failures"
import { ConfigProvider, Effect, FileSystem, Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { subscribe, unsubscribe } from "node:diagnostics_channel"
import type { ClientRequest } from "node:http"

import { DeploymentEnvironment, testChange } from "../../src/config/ProviderChanges.ts"

/** Collects the host of every HTTPS request, and ends each one before it leaves the machine. */
const requestedHosts = Effect.acquireRelease(
  Effect.sync(() => {
    const hosts = new Set<string>()
    const record = (message: unknown) => {
      const { request } = message as { readonly request: ClientRequest }
      hosts.add(request.host)
      request.destroy()
    }
    subscribe("http.client.request.created", record)

    return { hosts, record }
  }),
  ({ record }) => Effect.sync(() => unsubscribe("http.client.request.created", record))
)

it.live("asks the owner's buckets, not the storage the server already runs on", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const environment = ConfigProvider.fromEnvRecord({
      DOMAIN: "example.test",
      STORAGE_DIRECTORY: yield* fs.makeTempDirectoryScoped()
    })
    const { hosts } = yield* requestedHosts
    const key = { access: "access", secret: "secret" }
    const [files, backups] = ["a".repeat(32), "b".repeat(32)]
    const unreachable = expectFailure({ _tag: "ProviderCheckError", reason: "Unreachable" } as const)

    yield* Effect.gen(function*() {
      assert.deepStrictEqual((yield* StorageProvider).locations, ["local"])

      yield* testChange({ provider: "r2", fields: { ...key, account: files, bucket: "own-files" } }).pipe(unreachable)
      yield* testChange({
        provider: "backup",
        fields: { ...key, account: backups, bucket: "own-backups", retentionDays: "30" }
      }).pipe(unreachable)
    }).pipe(
      Effect.provide(Layer.provide(StorageProvider.layer, ConfigProvider.layer(environment))),
      Effect.provideService(DeploymentEnvironment, environment)
    )

    assert.deepStrictEqual([...hosts], [files, backups].map((account) => account + ".r2.cloudflarestorage.com"))
  }).pipe(Effect.provide([NodeServices.layer, FetchHttpClient.layer])))
