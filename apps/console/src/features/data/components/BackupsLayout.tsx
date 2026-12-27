/**
 * The Backups page once its reads are in, shared with its loading state.
 * @stability unstable
 * @since 0.0.1
 */
import { backupHistory } from "../model/backupHistory.ts"
import { recoveryReports } from "../model/backupReports.ts"
import type { BackupHost } from "./ArchiveActions.tsx"
import { BackupCard } from "./BackupCard.tsx"
import { BackupDetails } from "./BackupDetails.tsx"
import { BackupHistory } from "./BackupHistory.tsx"

/**
 * The answer first, then the short history and the details.
 * @internal
 */
export function BackupsLayout({ host, summary, stale }: {
  host: BackupHost | undefined
  summary: Readonly<Record<string, number>>
  stale: boolean
}) {
  const reports = recoveryReports(summary)

  return (
    <>
      <BackupCard host={host} reports={reports} next={summary.external_core_next_backup_ms} stale={stale} />
      <BackupHistory entries={backupHistory(reports, host?.history ?? [])} />
      {reports.map((report) => <BackupDetails key={report.name} report={report} named={reports.length > 1} />)}
    </>
  )
}
