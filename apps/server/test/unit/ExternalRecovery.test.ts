import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { externalReports } from "@envoyos/recovery/External"
import { ConfigProvider, Effect, FileSystem } from "effect"
import { TestClock } from "effect/testing"

it.effect("distinguishes an uploaded snapshot from matching checks and a fresh isolated restore", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const root = yield* fs.makeTempDirectoryScoped()
    const status = externalReports.pipe(Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({
      BACKUP_REPORT_DIR: root,
      BACKUP_REPORTS: "core,tide"
    }))))
    const now = 1797265551000
    yield* TestClock.setTime(now)
    yield* fs.makeDirectory(root + "/core")
    const snapshot = "a".repeat(64)
    const receipt = JSON.stringify({ snapshot, at: now, ok: true })
    yield* fs.writeFileString(root + "/core/snapshot.json", receipt)
    yield* fs.writeFileString(root + "/core/check.json", receipt.replace(snapshot, "b".repeat(64)))
    const first = yield* status
    assert.strictEqual(first.external_core_snapshot_status, 1)
    assert.strictEqual(first.external_core_check_status, 2)
    assert.strictEqual(first.external_core_restore_status, -1)
    assert.strictEqual(first.external_tide_snapshot_status, -1)
    assert.notInclude(JSON.stringify(first), snapshot)

    yield* fs.writeFileString(root + "/core/check.json", receipt)
    yield* fs.writeFileString(root + "/core/restore.json", receipt)
    yield* fs.writeFileString(
      root + "/core/inventory.json",
      JSON.stringify({
        at: now,
        bytes: 256,
        remote: 0,
        databases: [{ name: "workspace", bytes: 1024, connections: 3 }]
      })
    )
    const verified = yield* status
    assert.strictEqual(verified.external_core_database_workspace_bytes, 1024)
    assert.strictEqual(verified.external_core_database_workspace_connections, 3)
    assert.strictEqual(verified.external_core_remote, 0)
    assert.strictEqual(verified.external_core_check_status, 1)
    assert.strictEqual(verified.external_core_restore_status, 1)
    assert.strictEqual(verified.external_core_restore_latest, 1)
    yield* TestClock.adjust("26 hours")
    assert.strictEqual((yield* status).external_core_snapshot_status, 2)
    assert.strictEqual((yield* status).external_core_restore_status, 1)
    yield* TestClock.adjust("7 days")
    assert.strictEqual((yield* status).external_core_restore_status, 2)
    yield* fs.writeFileString(root + "/core/restore.json", receipt.replace("true", "false"))
    assert.strictEqual((yield* status).external_core_restore_status, 0)
    yield* fs.writeFileString(root + "/core/restore.json", "invalid")
    assert.strictEqual((yield* status).external_core_restore_status, 0)
  }).pipe(Effect.provide(NodeServices.layer)))
