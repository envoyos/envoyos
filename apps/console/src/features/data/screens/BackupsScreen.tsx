/**
 * Backups: whether the data is safe, where it goes, whether it can come back, and credentials a restore turned off.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { ArchiveIcon } from "@envoyos/ui/icons"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { EmptyState } from "../../../components/EmptyState.tsx"
import { StillConnecting } from "../../../components/LoadFailure.tsx"
import { PageColumn } from "../../../components/PageHeader.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { hostStatusAtom } from "../../platform/atoms/host.ts"
import { recoveryStatusAtom } from "../atoms/recovery.ts"
import { BackupsLayout } from "../components/BackupsLayout.tsx"
import { BackupsSkeleton } from "../components/DataSkeletons.tsx"
import { SuspendedCredentials } from "../components/SuspendedCredentials.tsx"

function Unread({ children, retry }: { children: string; retry: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-panel px-4 py-2.5 text-xs text-fg-muted shadow-card"
    >
      {children}
      <Button size="sm" variant="secondary" onClick={retry}>Try again</Button>
    </div>
  )
}

/**
 * The host and the backup report load apart, so a missing report never hides "Back up now".
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BackupsScreen() {
  const { href } = useScreen()
  const recovery = useAtomValue(recoveryStatusAtom)
  const refreshRecovery = useAtomRefresh(recoveryStatusAtom)
  const hostResult = useAtomValue(hostStatusAtom)
  const refreshHost = useAtomRefresh(hostStatusAtom)

  if (recovery._tag === "Initial" || hostResult._tag === "Initial") {
    return (
      <StillConnecting
        retry={() => {
          refreshRecovery()
          refreshHost()
        }}
      >
        <BackupsSkeleton />
      </StillConnecting>
    )
  }

  const host = Option.getOrUndefined(AsyncResult.value(hostResult)) ?? undefined
  const summary = Option.getOrUndefined(AsyncResult.value(recovery))
  const reported = !!summary && Object.keys(summary).length > 0

  if (host && !host.kit && !reported && recovery._tag === "Success") {
    return (
      <EmptyState
        icon={<ArchiveIcon />}
        title="Backups are not set up"
        body="Connect a bucket, and EnvoyOS backs up your apps and files every day."
        action={{ label: "Set up backups", href: href("services") }}
      />
    )
  }

  return (
    <PageColumn kind="list" className="grid max-w-[860px] gap-6 pb-16">
      {!host && <Unread retry={refreshHost}>Couldn’t reach the host, so backups can’t start from here.</Unread>}
      {recovery._tag === "Failure" && (
        <Unread retry={refreshRecovery}>
          {summary ? "Couldn’t refresh the backup report. This is the last one." : "Couldn’t load the backup report."}
        </Unread>
      )}
      <SuspendedCredentials />
      <BackupsLayout host={host} summary={summary ?? {}} stale={hostResult._tag === "Failure"} />
    </PageColumn>
  )
}
