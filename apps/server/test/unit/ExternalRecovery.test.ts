/**
 * Tests how external recovery reports tell an uploaded snapshot, matching checks and an isolated restore apart.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { externalReports } from "@envoyos/recovery/External"
import { RecoveryConfig } from "@envoyos/recovery/RecoveryConfig"
import { ConfigProvider, Effect, FileSystem, Layer } from "effect"
import { TestClock } from "effect/testing"

it.effect("distinguishes an uploaded snapshot from matching checks and a fresh isolated restore", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const root = yield* fs.makeTempDirectoryScoped()
    const status = externalReports.pipe(Effect.provide(RecoveryConfig.layer.pipe(Layer.provide(ConfigProvider.layer(
      ConfigProvider.fromUnknown({
        BACKUP_REPORT_DIR: root,
        BACKUP_REPORTS: "core,tide",
        ARCHIVE_ACCESS_KEY_ID: "managed"
      })
    )))))
    const now = 1797265551000
    yield* TestClock.setTime(now)
    yield* fs.makeDirectory(root + "/core")
    const snapshot = "a".repeat(64)
    const receipt = JSON.stringify({ format: 1, snapshot, at: now, ok: true })
    yield* fs.writeFileString(root + "/core/snapshot.json", receipt)
    yield* fs.writeFileString(root + "/core/check.json", receipt.replace(snapshot, "b".repeat(64)))
    const first = yield* status
    assert.strictEqual(first.external_core_snapshot_status, 1)
    assert.strictEqual(first.external_core_check_status, 2)
    assert.strictEqual(first.external_core_restore_status, -1)
    assert.strictEqual(first.external_tide_snapshot_status, -1)
    assert.notInclude(JSON.stringify(first), snapshot)
    assert.notProperty(first, "external_core_next_backup_ms")

    // 1797265551000 is 2026-12-14 16:25:51 UTC, past 04:00 in New York, so the next backup is the next day at 09:00 UTC.
    yield* fs.writeFileString(
      root + "/core/schedule.json",
      JSON.stringify({ format: 1, hour: 4, zone: "America/New_York" })
    )
    assert.strictEqual((yield* status).external_core_next_backup_ms, Date.UTC(2026, 11, 15, 9))

    const generation = "00000000-0000-4000-8000-000000000019"
    yield* fs.makeDirectory(root + "/core-kit")
    yield* fs.writeFileString(root + "/core-kit/generation", generation)
    yield* fs.writeFileString(root + "/core-kit/saved", generation)
    yield* fs.writeFileString(root + "/core/check.json", receipt)
    yield* fs.writeFileString(root + "/core/restore.json", receipt)
    yield* fs.writeFileString(
      root + "/core/inventory.json",
      JSON.stringify({
        format: 1,
        at: now,
        bytes: 256,
        generation,
        snapshot,
        boundary: now - 3000,
        expected: 2,
        copied: 2,
        complete: true,
        listed: true,
        points: 128,
        remote: 0,
        databases: [{ name: "workspace", bytes: 1024, connections: 3 }]
      })
    )
    assert.strictEqual((yield* status).external_core_replica_status, -1)
    yield* fs.writeFileString(root + "/core/replica.json", receipt.replace(snapshot, "b".repeat(64)))
    assert.strictEqual((yield* status).external_core_replica_status, 2)
    yield* fs.writeFileString(
      root + "/core/replica.json",
      JSON.stringify({
        format: 1,
        snapshot,
        at: now,
        ok: true,
        last: now - 3000,
        oldest: now - 86400000
      })
    )
    const verified = yield* status
    assert.strictEqual(verified.external_core_replica_status, 1)
    assert.strictEqual(verified.external_core_oldest_ms, now - 86400000)
    assert.strictEqual(verified.external_core_database_workspace_bytes, 1024)
    assert.strictEqual(verified.external_core_database_workspace_connections, 3)
    assert.strictEqual(verified.external_core_remote, 0)
    assert.strictEqual(verified.external_core_check_status, 1)
    assert.strictEqual(verified.external_core_restore_status, 1)
    assert.strictEqual(verified.external_core_restore_latest, 1)
    assert.strictEqual(verified.external_core_objects_status, 1)
    assert.strictEqual(verified.external_core_gap_seconds, 3)
    assert.strictEqual(verified.external_core_kit_status, 1)
    assert.notInclude(JSON.stringify(verified), generation)

    yield* fs.writeFileString(root + "/core-kit/generation", "changed")
    assert.strictEqual((yield* status).external_core_kit_status, 0)
    const inventory = root + "/core/inventory.json"
    yield* fs.writeFileString(inventory, (yield* fs.readFileString(inventory)).replace("\"copied\":2", "\"copied\":1"))
    assert.strictEqual((yield* status).external_core_objects_status, 0)
    yield* fs.writeFileString(
      root + "/core/snapshot.json",
      JSON.stringify({
        format: 1,
        at: now,
        ok: false,
        snapshot: "",
        last: now - 1000,
        reason: "repository"
      })
    )
    const interrupted = yield* status
    assert.strictEqual(interrupted.external_core_snapshot_status, 0)
    assert.strictEqual(interrupted.external_core_snapshot_last_ms, now - 1000)
    assert.strictEqual(interrupted.external_core_gap_seconds, 3)
    assert.strictEqual(interrupted.external_core_restore_latest, 0)

    yield* fs.writeFileString(root + "/core/snapshot.json", receipt)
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

it.effect("reports a missing off-site copy until the Core repository is remote", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const root = yield* fs.makeTempDirectoryScoped()
    const status = externalReports.pipe(Effect.provide(RecoveryConfig.layer.pipe(Layer.provide(ConfigProvider.layer(
      ConfigProvider.fromUnknown({ BACKUP_REPORT_DIR: root, BACKUP_REPORTS: "core" })
    )))))
    const now = 1797265551000
    const inventory = (remote: number) => JSON.stringify({ format: 1, at: now, bytes: 256, remote, databases: [] })
    yield* TestClock.setTime(now)
    yield* fs.makeDirectory(root + "/core")
    yield* fs.writeFileString(root + "/core/inventory.json", inventory(0))

    const local = yield* status

    assert.strictEqual(local.external_core_offsite_status, -1)
    assert.notProperty(local, "external_core_replica_status")

    yield* fs.writeFileString(root + "/core/inventory.json", inventory(1))

    assert.strictEqual((yield* status).external_core_offsite_status, 1)
  }).pipe(Effect.provide(NodeServices.layer)))

it.effect("reads a receipt or inventory of an unknown format as failing, not as healthy", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const root = yield* fs.makeTempDirectoryScoped()
    const status = externalReports.pipe(Effect.provide(RecoveryConfig.layer.pipe(Layer.provide(ConfigProvider.layer(
      ConfigProvider.fromUnknown({ BACKUP_REPORT_DIR: root, BACKUP_REPORTS: "core" })
    )))))
    const now = 1797265551000
    const snapshot = "a".repeat(64)
    yield* TestClock.setTime(now)
    yield* fs.makeDirectory(root + "/core")

    for (const format of [undefined, 2]) {
      yield* fs.writeFileString(root + "/core/snapshot.json", JSON.stringify({ format, snapshot, at: now, ok: true }))
      yield* fs.writeFileString(
        root + "/core/inventory.json",
        JSON.stringify({ format, at: now, bytes: 256, remote: 1, databases: [] })
      )

      const read = yield* status

      assert.strictEqual(read.external_core_snapshot_status, 0)
      assert.strictEqual(read.external_core_offsite_status, -1)
    }
  }).pipe(Effect.provide(NodeServices.layer)))
