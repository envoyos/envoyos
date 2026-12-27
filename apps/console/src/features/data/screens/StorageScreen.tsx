/**
 * How much the apps store, by app, then the newest uploads.
 * @stability unstable
 * @since 0.0.1
 */
import { FolderIcon } from "@envoyos/ui/icons"
import { Outlet, useParams } from "@tanstack/react-router"

import { EmptyState } from "../../../components/EmptyState.tsx"
import { Inspector } from "../../../components/Inspector.tsx"
import { PageColumn } from "../../../components/PageHeader.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { storageAtom } from "../atoms/storage.ts"
import { StorageSkeleton } from "../components/DataSkeletons.tsx"
import { FileLocation } from "../components/FileLocation.tsx"
import { NextPage } from "../components/NextPage.tsx"
import { RecentUploads } from "../components/RecentUploads.tsx"
import { StorageApps } from "../components/StorageApps.tsx"
import { StorageAppUse } from "../components/StorageAppUse.tsx"
import { StorageOverview } from "../components/StorageOverview.tsx"
import { storageUses } from "../model/storageUse.ts"

/**
 * The storage of every app on this page, or of one app when the URL names it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function StorageScreen() {
  const screen = useScreen()
  const { appId } = useParams({ strict: false })

  return (
    <QueryState atom={storageAtom(screen.view.before)} name="storage" pending={<StorageSkeleton />}>
      {(page) => {
        const selected = appId ? page.items.find((row) => row.id === appId) : undefined
        if (selected) {
          return (
            <Inspector key={selected.id} fullPage {...screen} row={selected} record={{ properties: false }}>
              <div className="grid gap-6">
                <StorageAppUse allocation={selected} />
                <Outlet />
              </div>
            </Inspector>
          )
        }
        if (!page.items.length) {
          return (
            <EmptyState
              icon={<FolderIcon />}
              title="No storage in use yet"
              body="Apps get storage when you install them."
              action={{ label: "Add an app", href: screen.href("applications") }}
            />
          )
        }

        const uses = storageUses(page.items)

        return (
          <PageColumn kind="list" className="grid gap-6 pb-16">
            <StorageOverview uses={uses}>
              <FileLocation />
            </StorageOverview>
            <div className="grid min-w-0">
              <StorageApps uses={uses} />
              <NextPage page="storage" next={page.next} />
            </div>
            <RecentUploads />
          </PageColumn>
        )
      }}
    </QueryState>
  )
}
