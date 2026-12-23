/**
 * The tabs of one app: overview, deployments, resources, intelligence, connections to other apps and settings.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import type { InstallationId } from "@envoyos/sdk/Identifiers"
import { Button, buttonVariants } from "@envoyos/ui/button"
import { ArrowUpRight, RocketIcon } from "@envoyos/ui/icons"
import { Skeleton } from "@envoyos/ui/skeleton"
import { useParams } from "@tanstack/react-router"
import { Option } from "effect"
import { AsyncResult, type Atom } from "effect/reactivity"
import type { ReactNode } from "react"

import { ActivityPanel } from "../../../components/RelatedActivity.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import type { DisplayRecord } from "../../../lib/displayRecord.ts"
import { humanize } from "../../../lib/humanize.ts"
import { ApplicationAccounts } from "../../connections/components/ApplicationAccounts.tsx"
import { ApplicationIntelligence } from "../../intelligence/components/ApplicationIntelligence.tsx"
import { applicationEventsAtom, applicationRunsAtom, applicationSchedulesAtom } from "../atoms/activity.ts"
import { applicationAtom } from "../atoms/applications.ts"
import { deploymentsAtom } from "../atoms/deployments.ts"
import { applicationMachinesAtom } from "../atoms/machines.ts"
import { ApplicationHost } from "../components/ApplicationHost.tsx"
import { ApplicationAccess, ApplicationResources } from "../components/ApplicationWorkloads.tsx"
import { AppLinks } from "../components/AppLinks.tsx"
import { InstallationHistory } from "../components/InstallationHistory.tsx"
import { InstallationPanel } from "../components/InstallationPanel.tsx"
import { useMachineRows } from "../hooks/useMachineRows.ts"
import { type ApplicationRow, policyId } from "../model/application.ts"
import type { Machine } from "../model/machine.ts"

// The layout route renders the pending, failure and not-found states, so a tab renders only a loaded app.
function useApplication(): ApplicationRow | undefined {
  const { appId } = useParams({ from: "/_app/applications/$appId" })

  return Option.getOrUndefined(AsyncResult.value(useAtomValue(applicationAtom(appId))))
}

function Activity({ atom, page }: {
  atom: Atom.Atom<AsyncResult.AsyncResult<ReadonlyArray<DisplayRecord>, unknown>>
  page: "runs" | "events" | "schedules"
}) {
  const { href } = useScreen()
  const result = useAtomValue(atom)
  const retry = useAtomRefresh(atom)

  return (
    <ActivityPanel
      page={page}
      href={href}
      loading={AsyncResult.isInitial(result)}
      failed={AsyncResult.isFailure(result)}
      rows={Option.getOrElse(AsyncResult.value(result), () => [])}
      retry={retry}
      id={"related-applications-" + page}
    />
  )
}

function Machines({ app }: { app: string }) {
  const { href } = useScreen()

  const atom = applicationMachinesAtom(app)
  const result = useAtomValue(atom)
  const retry = useAtomRefresh(atom)

  const machines: ReadonlyArray<Machine> = Option.getOrElse(AsyncResult.value(result), () => [])
  const rows = useMachineRows(machines)

  return (
    <ActivityPanel
      page="machines"
      href={href}
      loading={AsyncResult.isInitial(result)}
      failed={AsyncResult.isFailure(result)}
      rows={rows}
      retry={retry}
      id="related-applications-machines"
    />
  )
}

/**
 * Connected accounts, then recent runs, events, schedules and machines of the app.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationOverviewTab() {
  const app = useApplication()
  if (!app) return null

  const { installation } = app
  const id = policyId(app)

  return (
    <>
      {installation?.status === "active" && installation.healthy && !!installation.connections?.length && (
        <ApplicationAccounts key={installation.id} app={installation} />
      )}
      <div className="grid items-start gap-4 @min-[720px]:grid-cols-2">
        <Activity atom={applicationRunsAtom(id)} page="runs" />
        <div className="grid min-w-0 gap-4">
          <Activity atom={applicationEventsAtom(id)} page="events" />
          <Activity atom={applicationSchedulesAtom(id)} page="schedules" />
          <Machines app={id} />
        </div>
      </div>
    </>
  )
}

function HostRelease() {
  const { href } = useScreen()
  const result = useAtomValue(deploymentsAtom)
  const refresh = useAtomRefresh(deploymentsAtom)
  if (AsyncResult.isFailure(result)) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-2">
        Couldn’t load the host release.
        <Button variant="secondary" size="sm" onClick={refresh}>Retry</Button>
      </div>
    )
  }
  const loading = AsyncResult.isInitial(result)
  const release = Option.match(AsyncResult.value(result), {
    onNone: () => ({ id: "", version: "0.0.0", revision: "0000000" }),
    onSome: (releases) => releases[0]
  })
  if (!release) return <span>Unavailable</span>

  const version = release.version.replace(/^v/, "")
  const { revision } = release

  return (
    <Skeleton loading={loading} label="Loading host release">
      <a
        className="focus-ring inline-flex max-w-full flex-wrap items-center gap-2 hover:underline"
        aria-label={`View host release v${version}, revision ${revision.slice(0, 8)}`}
        href={href("deployments", release.id)}
      >
        v{version}
        <code className="text-xs text-fg-muted" title={revision}>{revision.slice(0, 8)}</code>
        <ArrowUpRight size={13} />
      </a>
    </Skeleton>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-field text-fg-muted">
        <RocketIcon size={20} />
      </span>
      <div>
        <h3 className="text-xs text-fg-muted">{title}</h3>
        <div className="text-base font-medium text-ink wrap-anywhere">{children}</div>
      </div>
    </div>
  )
}

/**
 * The app's release, publisher and audit history.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationDeploymentsTab() {
  const { href } = useScreen()
  const app = useApplication()
  if (!app) return null

  const { installation } = app
  const version = app.version?.replace(/^v/, "") ?? ""
  const capabilities = installation ? [] : app.capabilities
  const showHost = !installation && !!version

  return (
    <>
      <section className="min-w-0 overflow-hidden rounded-xl border border-hairline">
        <header className="flex flex-wrap items-center justify-between gap-3 bg-panel/50 p-4">
          <Section title={version ? "Current release" : "Host release"}>
            {version ? "v" + version : <HostRelease />}
          </Section>
          <a href={href("updates")} className={buttonVariants({ variant: "secondary" })}>
            Review updates <ArrowUpRight />
          </a>
        </header>
        {(installation || showHost || capabilities.length > 0) && (
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-5 gap-y-3 border-t border-hairline p-4 text-xs wrap-anywhere [&_dt]:text-fg-muted">
            {installation && (
              <>
                <dt>Publisher</dt>
                <dd>{installation.publisher}</dd>
                <dt>Revision</dt>
                <dd>{installation.revision}</dd>
              </>
            )}
            {showHost && (
              <>
                <dt>Host release</dt>
                <dd>
                  <HostRelease />
                </dd>
              </>
            )}
            {capabilities.length > 0 && (
              <>
                <dt>Capabilities</dt>
                <dd className="flex flex-wrap gap-1.5">
                  {capabilities.map((capability) => (
                    <span key={capability} title={capability} className="rounded-md bg-field px-2 py-1">
                      {humanize(capability)}
                    </span>
                  ))}
                </dd>
              </>
            )}
          </dl>
        )}
      </section>
      {installation && <InstallationHistory id={installation.id} slug={app.id} />}
    </>
  )
}

/**
 * The app's shared storage, schedules and recent runs.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationResourcesTab() {
  const app = useApplication()

  return app ? <ApplicationResources key={app.id} app={app} /> : null
}

/**
 * The app's model roles and AI spend.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationIntelligenceTab() {
  const app = useApplication()

  return app ? <ApplicationIntelligence app={policyId(app)} /> : null
}

/**
 * The links an installed app holds to other apps and the links other apps hold to it. A registered app is part of
 * EnvoyOS and has none.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationConnectionsTab() {
  const app = useApplication()
  if (!app) return null
  if (!app.installation) return <p className="text-fg-muted">Built-in apps have no connections to other apps.</p>

  return <AppLinks key={app.installation.id} installation={app.installation.id} />
}

/**
 * The capability switches of every app, the owner's emergency stop, and for an installed app its installation
 * settings and runtime controls.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationSettingsTab() {
  const app = useApplication()
  if (!app) return null
  if (!app.installation) return <ApplicationAccess key={app.id} app={app} />

  const id: InstallationId = app.installation.id

  return (
    <>
      <InstallationPanel key={id} app={app.installation} />
      <ApplicationAccess key={"access-" + id} app={app} />
      <ApplicationHost key={"host-" + id} installationId={id} />
    </>
  )
}
