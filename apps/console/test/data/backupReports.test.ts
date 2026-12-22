/** The backup report projection's off-site check. */
import { assert, it } from "@effect/vitest"

import { recoveryReports } from "../../src/features/data/model/backupReports.ts"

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
