/**
 * The short history on the Backups page.
 * @stability unstable
 * @since 0.0.1
 */
import type { HostStatus } from "@envoyos/protocol/Agent"
import type { StatusKind } from "@envoyos/ui/status"

import { backupOutcomeKinds, type BackupReport } from "./backupReports.ts"

/**
 * One line of the history. `last` is the earlier success of a check that no longer passes.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface BackupEntry {
  readonly key: string
  readonly name: string
  readonly outcome: string
  readonly kind: StatusKind
  readonly at: number
  readonly note: string | undefined
  readonly last: number | undefined
}

const kitActions: Readonly<Record<string, string>> = {
  kit: "Recovery kit created",
  confirmKit: "Recovery kit verified"
}

/**
 * The newest result of each check, with the kits the owner made, newest first. A backup the owner started shows as its
 * check, so its host receipt is left out. A check that never ran comes last.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function backupHistory(
  reports: ReadonlyArray<BackupReport>,
  history: (typeof HostStatus.Type)["history"]
): ReadonlyArray<BackupEntry> {
  const checks = reports.flatMap((report) =>
    report.checks.map((check): BackupEntry => ({
      key: report.name + check.kind,
      name: (reports.length > 1 ? report.name + " " : "") + check.label,
      outcome: check.outcome,
      kind: backupOutcomeKinds[check.outcome],
      at: check.at > 0 ? check.at : 0,
      note: check.earlier ? "On an earlier backup" : undefined,
      last: !check.passed && check.last > 0 && check.last !== check.at ? check.last : undefined
    }))
  )
  const kits = history.filter((entry) => entry.action in kitActions && entry.phase !== "running").slice(0, 3).map((
    entry
  ): BackupEntry => ({
    key: entry.id,
    name: kitActions[entry.action],
    outcome: entry.phase === "failed" ? "Failed" : "Passed",
    kind: entry.phase === "failed" ? "failed" : "success",
    at: entry.at,
    note: undefined,
    last: undefined
  }))

  return [...checks, ...kits].sort((left, right) => right.at - left.at)
}
