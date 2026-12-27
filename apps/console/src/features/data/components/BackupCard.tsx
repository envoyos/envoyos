/**
 * The card that answers the three backup questions: whether the data is safe, where the backups go and whether they can
 * be opened again.
 * @stability unstable
 * @since 0.0.1
 */
import { Button, buttonVariants } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { CloudIcon, HardDriveIcon, RotateCcwIcon } from "@envoyos/ui/icons"
import { InfoTip } from "@envoyos/ui/info-tip"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { backupHealth, type BackupReport } from "../model/backupReports.ts"
import { ArchiveActions, type BackupHost } from "./ArchiveActions.tsx"
import { RecoveryKit } from "./RecoveryKit.tsx"
import { RestoreDialog } from "./RestoreDialog.tsx"

/**
 * The backup answer, its destination, the recovery kit and the way to restore.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BackupCard({ host, reports, next, stale }: {
  host: BackupHost | undefined
  reports: ReadonlyArray<BackupReport>
  /** When the next daily backup starts, in Unix milliseconds. */
  next: number | undefined
  /** The host report could not be refreshed. */
  stale: boolean
}) {
  const { href } = useScreen()
  const format = useFormat()
  const [restoring, restore] = useState(false)

  const archive = host?.providers?.archive
  const offsite = !!archive || reports.some((report) => report.remote)
  const size = reports.reduce((total, report) => total + (report.size > 0 ? report.size : 0), 0)
  const stored = size > 0 ? format.bytes(size) + " in " : "In "

  return (
    <SettingsList aria-label="Backup status">
      <ArchiveActions host={host} health={backupHealth(reports)} next={next} stale={stale} />
      <SettingsRow
        icon={offsite ? <CloudIcon /> : <HardDriveIcon />}
        title={
          <>
            Where backups go
            <InfoTip label="About stored backups">
              <p>Backups are encrypted before they leave this server.</p>
              {archive && <p>Old backups expire, but the two newest always stay.</p>}
            </InfoTip>
          </>
        }
        hint={archive
          ? stored + archive.bucket +
            (archive.retentionDays ? ", kept for " + archive.retentionDays + " days" : "")
          : offsite
          ? stored + "off-site storage"
          : <span className="text-warning-fg">Only on this server. If it breaks, the backups are gone too.</span>}
      >
        <a className={buttonVariants({ variant: "secondary" })} href={href("services")}>
          {offsite ? "Change" : "Add a bucket"}
        </a>
      </SettingsRow>
      {host?.kit && <RecoveryKit host={host} kit={host.kit} stale={stale} />}
      <SettingsRow icon={<RotateCcwIcon />} title="Restore" hint="Bring back one app or the whole workspace.">
        <Button variant="secondary" onClick={() => restore(true)}>Restore…</Button>
      </SettingsRow>
      {restoring && (
        <RestoreDialog
          offsite={offsite}
          kitSaved={!host?.kit || host.kit.savedAt > 0}
          close={() => restore(false)}
        />
      )}
    </SettingsList>
  )
}
