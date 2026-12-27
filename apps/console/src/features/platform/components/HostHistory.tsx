/**
 * What the host did lately, and the apps the owner uninstalled but whose data is still here.
 * @stability unstable
 * @since 0.0.1
 */
import type { HostStatus } from "@envoyos/protocol/Agent"
import { AppMark } from "@envoyos/react-host/AppLabel"
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { useFormat } from "@envoyos/ui/format-provider"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { useState } from "react"

import { StatusValue } from "../../../components/Status.tsx"
import { humanize } from "../../../lib/humanize.ts"
import type { HostRequests } from "../hooks/useHostRequests.ts"
import { AppActionDialog } from "./AppActionDialog.tsx"
import { DatabaseDownload } from "./DatabaseDownload.tsx"

type Host = typeof HostStatus.Type

/**
 * The finished and failed host requests, newest first.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function HostHistory({ host }: { host: Host }) {
  const format = useFormat()
  const now = Date.now()
  if (!host.history.length) return null

  return (
    <Disclosure label="Recent changes">
      <ol className="divide-y divide-divider text-xs">
        {host.history.map((row) => (
          <li key={row.id} className="grid gap-x-4 gap-y-1 py-2 @min-[560px]:grid-cols-[minmax(0,1fr)_auto_7rem]">
            <span className="wrap-anywhere">{row.message || humanize(row.action)}</span>
            {row.phase === "complete" ? <span /> : <StatusValue name={row.phase} />}
            <time className="text-fg-muted tabular-nums @min-[560px]:text-right">{format.when(row.at, now)}</time>
          </li>
        ))}
      </ol>
    </Disclosure>
  )
}

function RemovedApp({ app, requests }: { app: Host["managed"][number]; requests: HostRequests }) {
  const format = useFormat()
  const [erasing, setErasing] = useState(false)
  const { send, disabled } = requests
  const name = humanize(app.slug)

  return (
    <SettingsRow
      icon={<AppMark app={app.slug} />}
      title={name}
      hint={app.static ? "Site files" : format.bytes(app.databaseBytes) + " of data"}
    >
      {!app.static && <DatabaseDownload app={app} name={name} requests={requests} />}
      <Button
        variant="ghost"
        className="text-danger-fg"
        disabled={disabled}
        aria-label={"Delete data of " + name}
        onClick={() => setErasing(true)}
      >
        Delete data
      </Button>
      <Button
        variant="secondary"
        disabled={disabled}
        aria-label={"Reinstall " + name}
        onClick={() => send({ action: "review", source: app.slug, grants: [], label: "" })}
      >
        Reinstall
      </Button>
      {erasing && (
        <AppActionDialog
          app={app}
          name={name}
          action="purge"
          send={send}
          disabled={disabled}
          close={() => setErasing(false)}
        />
      )}
    </SettingsRow>
  )
}

/**
 * Apps the owner uninstalled. Each can come back with its data, or lose it for good.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RemovedApps({ host, requests }: { host: Host; requests: HostRequests }) {
  const removed = host.managed.filter((app) => app.status === "removed")
  if (!removed.length) return null

  return (
    <SettingsList title="Uninstalled" description="Their data is still on your server.">
      {removed.map((app) => <RemovedApp key={app.id} app={app} requests={requests} />)}
    </SettingsList>
  )
}
