/**
 * The EnvoyOS version, automatic updates and the version of every installed app.
 * @stability unstable
 * @since 0.0.1
 */
import { IdentityMark } from "@envoyos/react-host/IdentityMark"
import { Alert } from "@envoyos/ui/alert"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"

import { PageColumn } from "../../../components/PageHeader.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { HostRequestPolling } from "../../platform/components/HostRequestPolling.tsx"
import { installationAtom } from "../atoms/installation.ts"
import { AppUpdateList } from "../components/AppUpdateList.tsx"
import { AutomaticUpdates } from "../components/AutomaticUpdates.tsx"
import { UpdatesSkeleton } from "../components/SettingsSkeleton.tsx"
import { SystemUpdate } from "../components/SystemUpdate.tsx"
import { useHostRequest } from "../hooks/useHostRequest.ts"

/**
 * One list for EnvoyOS itself, then one for the apps.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function UpdatesScreen() {
  const requests = useHostRequest()
  const { host, disabled, answer, send } = requests

  const updates = host?.updates

  return (
    <QueryState atom={installationAtom} name="updates" pending={<UpdatesSkeleton />}>
      {(status) => (
        <PageColumn kind="form" className="grid gap-6 pb-16">
          {answer?.phase === "running" && <HostRequestPolling />}
          {host?.offline && (
            <Alert announce tone="warning">The server is not answering. Updates continue once it is back.</Alert>
          )}
          <SettingsList>
            {status ?
              (
                <SystemUpdate
                  status={status}
                  check={() => {
                    if (updates && !disabled) send({ action: "scan" })
                  }}
                />
              ) :
              (
                <SettingsRow
                  icon={<IdentityMark app="home" size={20} />}
                  title="EnvoyOS"
                  hint={(updates ? "Version " + updates.platform + ". " : "") +
                    "Run envoyos service on your server to update it from here."}
                />
              )}
            {updates && <AutomaticUpdates policy={updates.policy} disabled={disabled} send={send} />}
          </SettingsList>
          <AppUpdateList requests={requests} />
        </PageColumn>
      )}
    </QueryState>
  )
}
