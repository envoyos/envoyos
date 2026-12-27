/**
 * The controls of a managed app the owner rarely needs: restart, repair, download its data and uninstall it.
 * @stability unstable
 * @since 0.0.1
 */
import type { HostStatus, Managed } from "@envoyos/protocol/Agent"
import { Button } from "@envoyos/ui/button"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { type ReactNode, useState } from "react"

import type { HostRequests } from "../hooks/useHostRequests.ts"
import { type HostAction, hostActionLabels, hostActionsOf } from "../model/hostActions.ts"
import { restoring } from "../model/installation.ts"
import { AppActionDialog } from "./AppActionDialog.tsx"
import { AppPoints } from "./AppPoints.tsx"
import { DatabaseDownload } from "./DatabaseDownload.tsx"

/**
 * One row per control the app offers in its state now.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AppMaintenance({ app, name, host, requests }: {
  app: typeof Managed.Type
  name: string
  host: typeof HostStatus.Type
  requests: HostRequests
}) {
  const [action, choose] = useState<HostAction>()
  const { send, last } = requests
  const { id, slug, revision } = app
  const disabled = requests.disabled || restoring(host, id)
  const actions = hostActionsOf(app)
  const running = last?.phase === "running" && "id" in last.request && last.request.id === id
    ? last.request.action
    : undefined

  const button = (item: HostAction, children: ReactNode = hostActionLabels[item]) => (
    <Button
      variant={item === "remove" ? "danger-soft" : "secondary"}
      disabled={disabled}
      loading={running === item}
      onClick={() => item === "start" ? send({ action: item, id, slug, revision }) : choose(item)}
    >
      {children}
    </Button>
  )

  return (
    <>
      <SettingsList title="Maintenance">
        {actions.includes("configure") && (
          <SettingsRow title="App settings" hint="Keys and options the app asks for">
            {button("configure", "Edit")}
          </SettingsRow>
        )}
        {(actions.includes("stop") || actions.includes("start")) && (
          <SettingsRow
            title={app.paused ? "Paused" : "Pause or restart"}
            hint={app.paused
              ? "The app and its jobs wait until you start it."
              : app.sleeping
              ? "The app sleeps and starts when a job is due."
              : "Restart it when it acts up."}
          >
            {actions.includes("stop") && button("stop")}
            {actions.includes("restart") && button("restart")}
            {actions.includes("start") && button("start")}
          </SettingsRow>
        )}
        {actions.includes("repair") && (
          <SettingsRow title="Repair" hint="Downloads this version again. Your data stays.">
            {button("repair")}
          </SettingsRow>
        )}
        {actions.includes("export") && (
          <SettingsRow title="Download its data" hint="The database, without files">
            <DatabaseDownload app={app} name={name} requests={requests} />
          </SettingsRow>
        )}
        {actions.includes("remove") && (
          <SettingsRow title="Uninstall" hint="Its data stays until you delete it.">
            {button("remove")}
          </SettingsRow>
        )}
      </SettingsList>
      <AppPoints host={host} app={app} requests={requests} />
      {action && (
        <AppActionDialog
          app={app}
          name={name}
          action={action}
          send={send}
          disabled={disabled}
          close={() => choose(undefined)}
        />
      )}
    </>
  )
}
