/**
 * The Settings tab of one app: name, access, storage, upkeep and removal.
 * @stability unstable
 * @since 0.0.1
 */
import { Disclosure } from "@envoyos/ui/collapsible"
import { Identifier } from "@envoyos/ui/identifier"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import type { ReactNode } from "react"

import type { HostRequests } from "../hooks/useHostRequests.ts"
import { type ApplicationRow, policyId } from "../model/application.ts"
import { readsRecords } from "../model/guestInviteForm.ts"
import { managedApp } from "../model/listedApplication.ts"
import type { Workload } from "../model/workload.ts"
import { AppName, AppPower } from "./AppIdentitySettings.tsx"
import { AppMaintenance } from "./AppMaintenance.tsx"
import { AppPermissions, CheckAccess } from "./AppPermissions.tsx"
import { AppSwitches } from "./AppSwitches.tsx"
import { GuestInvite } from "./GuestInvite.tsx"
import { StorageLimit } from "./StorageLimit.tsx"

type Installation = NonNullable<ApplicationRow["installation"]>

function Details({ app, limits }: { app: Installation; limits: string | undefined }) {
  const facts: ReadonlyArray<readonly [string, ReactNode]> = [
    ["App ID", <Identifier key="id" value={app.id} />],
    ["Publisher", <Identifier key="publisher" value={app.publisher} />],
    ["Change number", app.revision],
    ["Uses now", limits],
    ["Permission names", app.grants.join(", ") || "None"]
  ]

  return (
    <Disclosure label="Details">
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-5 gap-y-2.5 px-1 text-xs wrap-anywhere [&_dt]:text-fg-muted">
        {facts.map(([label, value]) =>
          value === undefined ? null : (
            <div key={label} className="contents">
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          )
        )}
      </dl>
      <div>
        <CheckAccess app={app} />
      </div>
    </Disclosure>
  )
}

/**
 * The settings of an installed app, or the few a built-in one has.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AppSettings({ app, workload, requests }: {
  app: ApplicationRow
  workload: Workload | undefined
  requests: HostRequests
}) {
  const { host } = requests
  const { installation } = app
  const id = policyId(app)
  const managed = managedApp(host, app)

  return (
    <div className="mx-auto grid w-full max-w-[760px] min-w-0 gap-6 pt-1">
      {(installation || workload) && (
        <SettingsList title="General">
          {installation && (
            <>
              <AppName app={installation} />
              <AppPower app={installation} managed={managed} requests={requests} />
            </>
          )}
          {workload && <StorageLimit app={id} name={app.name} usage={workload.storage} />}
          {installation?.status === "active" && installation.healthy &&
            installation.guestAccess?.actions.some(readsRecords) && (
            <SettingsRow title="Guests" hint="Let someone else use part of this app.">
              <GuestInvite apps={[{ ...installation, guestAccess: installation.guestAccess }]} />
            </SettingsRow>
          )}
        </SettingsList>
      )}
      {installation && <AppPermissions app={installation} />}
      {workload && <AppSwitches app={id} workload={workload} />}
      {host && managed && <AppMaintenance app={managed} name={app.name} host={host} requests={requests} />}
      {installation && (
        <Details
          app={installation}
          limits={managed?.cpu ? managed.cpu + " CPU, " + managed.memory + " memory" : undefined}
        />
      )}
      {!installation && !workload && <p className="text-fg-muted">This app has no settings.</p>}
    </div>
  )
}
