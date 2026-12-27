/**
 * Applications view.
 * @stability unstable
 * @since 0.0.1
 */
import type { HostStatus } from "@envoyos/protocol/Agent"
import { Button } from "@envoyos/ui/button"
import { PlusIcon } from "@envoyos/ui/icons"
import { useState } from "react"

import { PageColumn } from "../../../components/PageHeader.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { applicationsAtom } from "../atoms/applications.ts"
import { AddApp } from "../components/AddApp.tsx"
import { AppMenu, OpenApp } from "../components/AppActions.tsx"
import { AppCatalog } from "../components/AppCatalog.tsx"
import { ApplicationsSkeleton } from "../components/ApplicationsSkeleton.tsx"
import { HostHistory, RemovedApps } from "../components/HostHistory.tsx"
import { HostNotices } from "../components/HostNotices.tsx"
import { InstallReview, WaitingReview } from "../components/InstallReview.tsx"
import { RestoreNotices } from "../components/RestoreStatus.tsx"
import { type HostRequests, useHostRequests } from "../hooks/useHostRequests.ts"
import { useInstallReview } from "../hooks/useInstallReview.ts"
import type { ApplicationRow } from "../model/application.ts"
import { listedApplication, managedApp } from "../model/listedApplication.ts"
import { applicationList } from "../model/listings.tsx"

type Host = typeof HostStatus.Type

function FirstApps({ host, requests }: { host: Host; requests: HostRequests }) {
  return (
    <section className="@container mx-auto grid w-full max-w-[640px] gap-2">
      <h2 className="text-[15px] font-semibold text-ink">Add your first app</h2>
      <AppCatalog host={host} requests={requests} />
    </section>
  )
}

function Applications({ rows }: { rows: ReadonlyArray<ApplicationRow> }) {
  const requests = useHostRequests()
  const review = useInstallReview(requests)
  const [adding, setAdding] = useState(false)
  const { host, last } = requests

  return (
    <div className="h-full overflow-auto">
      <PageColumn kind="list" className="grid gap-2 pb-2 empty:hidden">
        <HostNotices requests={requests} quiet={adding || !!review.shown} />
        {review.waiting && <WaitingReview plan={review.waiting} open={review.open} />}
        {host && <RestoreNotices host={host} requests={requests} />}
        {!rows.length && host && <FirstApps host={host} requests={requests} />}
      </PageColumn>
      {rows.length > 0 && (
        // The list takes its own height, so the uninstalled apps follow it on the page.
        <div className="[&>div]:h-auto">
          <ResourceList
            listing={{
              ...applicationList,
              actions: (row) => (
                <div className="flex min-h-7 items-center justify-end gap-1.5">
                  <OpenApp app={row} managed={managedApp(host, row)} requests={requests} />
                  <AppMenu app={row} managed={managedApp(host, row)} requests={requests} />
                </div>
              )
            }}
            rows={rows.map((row) => listedApplication(row, host, last))}
            action={host && (
              <Button size="sm" onClick={() => setAdding(true)}>
                <PlusIcon /> Add app
              </Button>
            )}
          />
        </div>
      )}
      {host && (
        <PageColumn kind="list" className="grid gap-6 pb-10">
          <RemovedApps host={host} requests={requests} />
          <HostHistory host={host} />
        </PageColumn>
      )}
      {host && adding && !review.shown && <AddApp host={host} requests={requests} close={() => setAdding(false)} />}
      {host && review.shown && (
        <InstallReview
          plan={review.shown}
          host={host}
          requests={requests}
          close={() => {
            setAdding(false)
            review.close()
          }}
        />
      )}
    </div>
  )
}

/**
 * Every app with Open in its row, and the catalog behind "Add app". A new owner sees the catalog itself.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationsScreen() {
  return (
    <QueryState atom={applicationsAtom} name="applications" pending={<ApplicationsSkeleton />}>
      {(rows) => <Applications rows={rows} />}
    </QueryState>
  )
}
