/**
 * The tabs of one app: overview, settings, AI, connections to other apps and history.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { useParams } from "@tanstack/react-router"
import { Option } from "effect"
import { AsyncResult, type Atom } from "effect/reactivity"

import { QueryState } from "../../../components/QueryState.tsx"
import { ActivityPanel } from "../../../components/RelatedActivity.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import type { DisplayRecord } from "../../../lib/displayRecord.ts"
import { ApplicationAccounts } from "../../connections/components/ApplicationAccounts.tsx"
import { ApplicationIntelligence } from "../../intelligence/components/ApplicationIntelligence.tsx"
import { applicationEventsAtom, applicationRunsAtom } from "../atoms/activity.ts"
import { applicationAtom } from "../atoms/applications.ts"
import { applicationMachinesAtom } from "../atoms/machines.ts"
import { workloadAtom } from "../atoms/workloads.ts"
import { AppFacts } from "../components/AppFacts.tsx"
import { AppHistory } from "../components/AppHistory.tsx"
import { AppLinks } from "../components/AppLinks.tsx"
import { AppSettings } from "../components/AppSettings.tsx"
import { BackgroundJobs } from "../components/BackgroundJobs.tsx"
import { usePageHostRequests } from "../hooks/useHostRequests.ts"
import { useMachineRows } from "../hooks/useMachineRows.ts"
import { type ApplicationRow, policyId } from "../model/application.ts"
import { listedApplication, managedApp } from "../model/listedApplication.ts"

// The layout route renders the pending, failure and not-found states, so a tab renders only a loaded app.
function useApplication(): ApplicationRow | undefined {
  const { appId } = useParams({ from: "/_app/applications/$appId" })

  return Option.getOrUndefined(AsyncResult.value(useAtomValue(applicationAtom(appId))))
}

function Activity({ atom, page }: {
  atom: Atom.Atom<AsyncResult.AsyncResult<ReadonlyArray<DisplayRecord>, unknown>>
  page: "runs" | "events"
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

// Few apps use worker machines, so the panel shows only for an app that has one.
function Machines({ app }: { app: string }) {
  const { href } = useScreen()
  const atom = applicationMachinesAtom(app)
  const result = useAtomValue(atom)
  const retry = useAtomRefresh(atom)
  const rows = useMachineRows(Option.getOrElse(AsyncResult.value(result), () => []))
  if (!rows.length) return null

  return (
    <ActivityPanel
      page="machines"
      href={href}
      loading={false}
      failed={AsyncResult.isFailure(result)}
      rows={rows}
      retry={retry}
      id="related-applications-machines"
    />
  )
}

/**
 * The app's facts and accounts, then what it did lately and what it does next.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationOverviewTab() {
  const app = useApplication()
  const { host, last } = usePageHostRequests()
  const workload = Option.getOrUndefined(AsyncResult.value(useAtomValue(workloadAtom(app ? policyId(app) : ""))))
  if (!app) return null

  const { installation } = app
  const id = policyId(app)

  return (
    <>
      <AppFacts app={listedApplication(app, host, last)} managed={managedApp(host, app)} workload={workload} />
      {installation?.status === "active" && installation.healthy && !!installation.connections?.length && (
        <ApplicationAccounts key={installation.id} app={installation} />
      )}
      <div className="grid items-start gap-4 @min-[720px]:grid-cols-2">
        <Activity atom={applicationRunsAtom(id)} page="runs" />
        <div className="grid min-w-0 gap-4">
          {workload && (workload.schedules.length > 0 || workload.runs.length > 0) && (
            <BackgroundJobs app={id} workload={workload} />
          )}
          <Activity atom={applicationEventsAtom(id)} page="events" />
          <Machines app={id} />
        </div>
      </div>
    </>
  )
}

/**
 * The versions the app ran and what changed on it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationDeploymentsTab() {
  const app = useApplication()
  const { host, last } = usePageHostRequests()

  return app ? <AppHistory app={listedApplication(app, host, last)} /> : null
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
  if (!app.installation) {
    return <p className="py-6 text-fg-muted">This app is part of EnvoyOS and uses no other apps.</p>
  }

  return <AppLinks key={app.installation.id} installation={app.installation.id} />
}

/**
 * Everything the owner can change about one app.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationSettingsTab() {
  const app = useApplication()
  const requests = usePageHostRequests()
  if (!app) return null

  return (
    <QueryState
      atom={workloadAtom(policyId(app))}
      name="settings"
      pending={
        <div role="status" aria-label="Loading settings" className="mx-auto grid w-full max-w-[760px] gap-6">
          <SkeletonBox height={156} width="100%" radius={12} />
          <SkeletonBox height={260} width="100%" radius={12} />
        </div>
      }
    >
      {(workload) => <AppSettings key={app.id} app={app} workload={workload} requests={requests} />}
    </QueryState>
  )
}
