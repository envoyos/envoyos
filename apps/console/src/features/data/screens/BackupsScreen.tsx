/**
 * Workspace recovery: host backups, the recovery kit, credentials a restore suspended, and backup reports.
 * @stability unstable
 * @since 0.0.1
 */
import { QueryState } from "../../../components/QueryState.tsx"
import { recoveryStatusAtom } from "../atoms/recovery.ts"
import { ArchiveActions } from "../components/ArchiveActions.tsx"
import { BackupReports } from "../components/BackupReports.tsx"
import { BackupsSkeleton } from "../components/DataSkeletons.tsx"
import { RecoveryKit } from "../components/RecoveryKit.tsx"
import { SuspendedCredentials } from "../components/SuspendedCredentials.tsx"

/**
 * The host controls load on their own; the reports wait for the recovery summary.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BackupsScreen() {
  return (
    <div className="h-full overflow-auto">
      <section className="grid gap-3 px-3 pt-4 @min-[720px]:px-[22px]">
        <ArchiveActions />
        <RecoveryKit />
        <SuspendedCredentials />
      </section>
      <QueryState atom={recoveryStatusAtom} name="backups" pending={<BackupsSkeleton />}>
        {(summary) => <BackupReports summary={summary} />}
      </QueryState>
    </div>
  )
}
