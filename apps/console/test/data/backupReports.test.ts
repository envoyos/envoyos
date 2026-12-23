/** The backup report projection: the off-site check and the last backup. */
import { assert, it } from "@effect/vitest"

import { recoveryReports } from "../../src/features/data/model/backupReports.ts"
import { lastBackup } from "../../src/features/home/model/lastBackup.ts"

it("asks for a backup bucket in Services when backups stay on the host", () => {
  const [report] = recoveryReports({
    external_core_snapshot_status: 1,
    external_core_check_status: 1,
    external_core_restore_status: 1,
    external_core_offsite_status: -1
  })

  const offsite = report?.checks.find((check) => check.kind === "offsite")

  assert.strictEqual(offsite?.outcome, "Missing")
  assert.strictEqual(report?.action, offsite?.action)
  assert.include(report?.action, "Services")
  assert.isTrue(report?.services)
})

it("reads the last backup from the last success and flags a failed newest attempt", () => {
  assert.deepStrictEqual(
    lastBackup({ external_core_snapshot_status: 1, external_core_snapshot_ms: 5_000 }),
    { at: 5_000, failed: false }
  )
  assert.deepStrictEqual(
    lastBackup({
      external_core_snapshot_status: 0,
      external_core_snapshot_ms: 9_000,
      external_core_snapshot_last_ms: 5_000
    }),
    { at: 5_000, failed: true }
  )
})
