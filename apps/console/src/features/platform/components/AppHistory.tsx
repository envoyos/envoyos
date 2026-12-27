/**
 * The History tab of one app: the version it runs, then what changed on it and who changed it.
 * @stability unstable
 * @since 0.0.1
 */
import type { History } from "@envoyos/api/Installations"
import { permissionsOf } from "@envoyos/react-host/Permissions"
import type { InstallationId } from "@envoyos/sdk/Identifiers"
import { Button, buttonVariants } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { useFormat } from "@envoyos/ui/format-provider"
import { DownloadIcon } from "@envoyos/ui/icons"
import { Identifier } from "@envoyos/ui/identifier"
import { SearchField } from "@envoyos/ui/search-field"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { Skeleton } from "@envoyos/ui/skeleton"
import { useState } from "react"

import { QueryState } from "../../../components/QueryState.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize } from "../../../lib/humanize.ts"
import { deploymentsAtom } from "../atoms/deployments.ts"
import { installationHistoryAtom } from "../atoms/installations.ts"
import type { ListedApplication } from "../model/application.ts"

type Event = typeof History.Type["events"][number]

const actionLabels: Readonly<Record<string, string>> = {
  install: "Installed",
  reinstall: "Installed again",
  update: "Updated",
  rollback: "Went back to an earlier version",
  grants: "Permissions changed",
  rename: "Renamed",
  reset: "Name reset",
  disable: "Turned off",
  enable: "Turned on",
  remove: "Uninstalled",
  "link.grant": "Connection allowed",
  "link.revoke": "Connection revoked",
  "link.mode": "Connection changed"
}

const actionLabel = (action: string) => actionLabels[action] ?? humanize(action)

// Below this many changes, looking is faster than searching.
const searchable = 8

function Change({ event }: { event: Event }) {
  const format = useFormat()

  return (
    <li className="px-4 py-2.5">
      <Disclosure
        label={
          <span className="flex min-w-0 flex-wrap items-center gap-x-3">
            <span className="font-medium">{actionLabel(event.action)}</span>
            {event.outcome !== "success" && <StatusValue name={event.outcome} />}
          </span>
        }
        trailing={format.when(event.at, Date.now())}
      >
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-5 gap-y-2 pb-1 pl-5 text-xs wrap-anywhere [&_dt]:text-fg-muted">
          <dt>By</dt>
          <dd>{event.actor}</dd>
          <dt>Why</dt>
          <dd>{event.reason}</dd>
          <dt>Could then</dt>
          <dd>{permissionsOf(event.grants).map(({ label }) => label).join(", ") || "Use only its own data"}</dd>
          <dt>Change number</dt>
          <dd>{event.revision}</dd>
          <dt>Release</dt>
          <dd>
            <Identifier value={event.digest} />
          </dd>
          <dt>Request</dt>
          <dd>
            <Identifier value={event.requestId} />
          </dd>
        </dl>
      </Disclosure>
    </li>
  )
}

function Changes({ history, slug }: { history: typeof History.Type; slug: string }) {
  const [filter, setFilter] = useState("")
  const needle = filter.trim().toLowerCase()
  const events = history.events.filter((event) =>
    [...Object.values(event), actionLabel(event.action)].join(" ").toLowerCase().includes(needle)
  )

  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ application: slug, ...history, events }, null, 2)], { type: "application/json" })
    )

    const anchor = document.createElement("a")
    anchor.href = url
    anchor.download = slug + "-changes.json"
    anchor.click()

    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <SettingsList
      title="Changes"
      description={history.retentionDays === null ? undefined : "Kept for " + history.retentionDays + " days"}
      actions={
        <>
          {history.events.length > searchable && (
            <SearchField
              className="w-44"
              aria-label="Search changes"
              placeholder="Search changes"
              value={filter}
              onValueChange={setFilter}
            />
          )}
          <Button variant="ghost" disabled={!events.length} onClick={download}>
            <DownloadIcon />Export
          </Button>
        </>
      }
    >
      {events.length
        ? (
          <ol className="divide-y divide-divider">
            {events.map((event) => <Change key={event.requestId + event.action + event.at} event={event} />)}
          </ol>
        )
        : <p className="p-4 text-[13px] text-fg-muted">{filter ? "No change matches." : "Nothing changed yet."}</p>}
    </SettingsList>
  )
}

function InstallationChanges({ id, slug }: { id: InstallationId; slug: string }) {
  return (
    <QueryState
      atom={installationHistoryAtom(id)}
      name="changes"
      pending={
        <Skeleton loading label="Loading changes">
          <Changes history={{ retentionDays: 90, events: [] }} slug={slug} />
        </Skeleton>
      }
    >
      {(history) => <Changes history={history} slug={slug} />}
    </QueryState>
  )
}

function BuiltInVersion() {
  const { href } = useScreen()

  return (
    <QueryState atom={deploymentsAtom} name="the version" pending={<SettingsRow title="Comes with EnvoyOS" />}>
      {([release]) => (
        <SettingsRow
          title="Comes with EnvoyOS"
          hint={release ? "Version " + release.version.replace(/^v/, "") + ". It updates with the server." : undefined}
        >
          {release && (
            <a className={buttonVariants({ variant: "secondary" })} href={href("deployments", release.id)}>
              View release
            </a>
          )}
        </SettingsRow>
      )}
    </QueryState>
  )
}

/**
 * The version `app` runs and, for an installed app, every recorded change.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AppHistory({ app }: { app: ListedApplication }) {
  const { href } = useScreen()
  const { installation, update } = app

  return (
    <div className="mx-auto grid w-full max-w-[760px] min-w-0 gap-6 pt-1">
      <SettingsList title="Version">
        {installation
          ? (
            <SettingsRow
              title={"Version " + installation.version}
              hint={update ? "Version " + update + " is available" : "No update waiting"}
            >
              <a className={buttonVariants({ variant: update ? "primary" : "secondary" })} href={href("updates")}>
                {update ? "Update" : "View updates"}
              </a>
            </SettingsRow>
          )
          : <BuiltInVersion />}
      </SettingsList>
      {installation && <InstallationChanges id={installation.id} slug={app.id} />}
    </div>
  )
}
