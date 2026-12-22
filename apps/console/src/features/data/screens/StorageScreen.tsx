/**
 * Per-installation quota and physical retention.
 * @stability unstable
 * @since 0.0.1
 */
import { Outlet, useParams } from "@tanstack/react-router"

import { Inspector } from "../../../components/Inspector.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { storageAtom } from "../atoms/storage.ts"
import { StorageSkeleton } from "../components/DataSkeletons.tsx"
import { FileLocation } from "../components/FileLocation.tsx"
import { NextPage } from "../components/NextPage.tsx"
import { StorageAllocations } from "../components/StorageAllocations.tsx"
import { storageRecord } from "../model/listings.ts"

/**
 * The file location, then the allocations of this page, or one application's allocation when the URL names it.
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
            <Inspector key={selected.id} fullPage {...screen} row={selected} record={storageRecord}>
              <Outlet />
            </Inspector>
          )
        }

        return (
          <>
            {!screen.operator.preview && <FileLocation />}
            <StorageAllocations allocations={page.items} />
            <NextPage page="storage" next={page.next} />
          </>
        )
      }}
    </QueryState>
  )
}
