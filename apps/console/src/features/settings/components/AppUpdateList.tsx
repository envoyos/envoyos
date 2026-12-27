/**
 * The installed apps with their version and the one thing to do about it.
 * @stability unstable
 * @since 0.0.1
 */
import type { Installed } from "@envoyos/api/Installations"
import { AppMark } from "@envoyos/react-host/AppLabel"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Alert } from "@envoyos/ui/alert"
import { Button } from "@envoyos/ui/button"
import { DropdownMenuItem } from "@envoyos/ui/dropdown-menu"
import { useFormat } from "@envoyos/ui/format-provider"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { useState } from "react"

import { RowMenu } from "../../../components/RowMenu.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { installedAtom } from "../../platform/atoms/applications.ts"
import { restoring } from "../../platform/model/installation.ts"
import type { HostRequest } from "../hooks/useHostRequest.ts"
import { canUpdate, rollbackOf, updateNote, updateTo, type VersionChange } from "../model/appUpdate.ts"
import { AppUpdateDialog } from "./AppUpdateDialog.tsx"
import { AppUpdateSettings } from "./AppUpdateSettings.tsx"

type App = typeof Installed.Type

function AppRow({ app, requests, change }: {
  app: App
  requests: HostRequest
  change: (change: VersionChange) => void
}) {
  const { href } = useScreen()
  const [configuring, configure] = useState(false)
  const { host, disabled, answer } = requests

  const updates = host?.updates
  const item = updates?.items.find((row) => row.slug === app.slug)
  const managed = host?.managed.find((row) => row.slug === app.slug)
  const previous = managed?.status === "removed" ? undefined : managed && rollbackOf(managed)
  const recovering = !!host && restoring(host, app.id)
  const blocked = disabled || recovering || !!updates?.scheduled
  const updating = answer?.phase === "running" && answer.request.action === "updates" && item && !item.blocked

  const note = recovering
    ? "It is being restored. Update it afterwards."
    : item && updateNote(item, updates?.failures ?? [])

  return (
    <SettingsRow
      className="flex-nowrap"
      icon={<AppMark app={app.slug} />}
      title={<a className="focus-ring rounded-sm hover:underline" href={href("applications", app.slug)}>{app.name}</a>}
      hint={
        <>
          {item ? item.version + " is ready. You have " + app.version + "." : "Version " + app.version}
          {note && " " + note}
        </>
      }
    >
      {item && managed && canUpdate(item)
        ? (
          <Button
            aria-label={"Update " + app.name}
            loading={!!updating}
            disabled={blocked}
            onClick={() => change(updateTo(managed, item))}
          >
            Update
          </Button>
        )
        : app.status !== "active" || !app.healthy
        ? <StatusValue name={app.status === "active" ? "unhealthy" : app.status} />
        : !item && <span className="text-xs text-fg-muted">Up to date</span>}
      {updates && managed && (
        <RowMenu label={app.name}>
          {previous && (
            <DropdownMenuItem disabled={blocked || !!managed.paused} onSelect={() => change(previous)}>
              Go back to {previous.version}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => configure(true)}>Update settings</DropdownMenuItem>
        </RowMenu>
      )}
      {configuring && updates && (
        <AppUpdateSettings
          slug={app.slug}
          name={app.name}
          policy={updates.policy}
          disabled={disabled}
          send={requests.send}
          close={() => configure(false)}
        />
      )}
    </SettingsRow>
  )
}

function Rows() {
  return Array.from({ length: 4 }, (_, index) => (
    <SettingsRow
      key={index}
      icon={<SkeletonBox width={16} height={16} radius={5} />}
      title={<SkeletonBox width={90} height={13} />}
      hint={<SkeletonBox width={120} height={11} />}
    >
      <SkeletonBox width={72} height={28} radius={14} />
    </SettingsRow>
  ))
}

/**
 * Lists the installed apps. Updates that only change the version can all be installed at once, now or at night.
 * @internal
 */
export function AppUpdateList({ requests }: { requests: HostRequest }) {
  const format = useFormat()
  const installed = useAtomValue(installedAtom)
  const retry = useAtomRefresh(installedAtom)
  const [changing, change] = useState<{ version: VersionChange; name: string }>()
  const { host, disabled, answer, send } = requests

  const updates = host?.updates
  const eligible = updates?.items.filter((item) => !item.blocked) ?? []
  const held = !!host && eligible.some((item) => restoring(host, item.id))
  const at = updates && format.clock(updates.policy.hour * 60)

  if (installed._tag === "Failure") {
    return (
      <Alert announce tone="danger" action={<Button size="sm" variant="secondary" onClick={retry}>Retry</Button>}>
        Couldn’t load your apps.
      </Alert>
    )
  }
  if (installed._tag === "Success" && !installed.value.length) return null

  const problems = [
    ...updates?.errors ?? [],
    ...answer?.phase === "failed" && !changing ? [answer.message] : []
  ]

  return (
    <div className="grid min-w-0 gap-3">
      {updates?.scheduled && (
        <Alert
          tone="info"
          action={
            <Button size="sm" variant="secondary" disabled={disabled} onClick={() => send({ action: "unschedule" })}>
              Cancel
            </Button>
          }
        >
          {eligible.length === 1 ? "1 app updates" : eligible.length + " apps update"} at {at}.
        </Alert>
      )}
      {[...new Set(problems)].map((message) => <Alert announce key={message} tone="danger">{message}</Alert>)}
      <SettingsList
        title="Apps"
        actions={updates && eligible.length > 0 && !updates.scheduled && (
          <>
            {eligible.length > 1 && (
              <Button
                variant="secondary"
                disabled={disabled || held}
                onClick={() => send({ action: "updates", approval: updates.approval, scheduled: false })}
              >
                Update all
              </Button>
            )}
            <RowMenu label="app updates">
              <DropdownMenuItem
                disabled={disabled || held}
                onSelect={() => send({ action: "updates", approval: updates.approval, scheduled: true })}
              >
                Update at {at}
              </DropdownMenuItem>
            </RowMenu>
          </>
        )}
      >
        {installed._tag === "Success" ?
          installed.value.map((app) => (
            <AppRow
              key={app.id}
              app={app}
              requests={requests}
              change={(version) => change({ version, name: app.name })}
            />
          )) :
          <Rows />}
      </SettingsList>
      {changing && (
        <AppUpdateDialog
          change={changing.version}
          name={changing.name}
          requests={requests}
          close={() => change(undefined)}
        />
      )}
    </div>
  )
}
