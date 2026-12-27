/**
 * Clients paired with the workspace: extensions, terminals, services and workers.
 * @stability unstable
 * @since 0.0.1
 */
import { buttonVariants } from "@envoyos/ui/button"
import { useParams } from "@tanstack/react-router"

import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { devicesAtom } from "../atoms/access.ts"
import { RemoveDeviceButton } from "../components/AccessActions.tsx"
import { deviceList, deviceRecord } from "../components/accessListings.tsx"
import { AccessSkeleton } from "../components/AccessSkeleton.tsx"

/**
 * Lists the paired clients and opens one as a record page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DevicesScreen() {
  const { view, href } = useScreen()
  const { deviceId } = useParams({ strict: false })

  return (
    <QueryState atom={devicesAtom(view.before)} name="devices" pending={<AccessSkeleton />}>
      {(page) => {
        const selected = page.items.find(({ id }) => id === deviceId)

        return (
          <ResourceList
            listing={deviceList}
            record={deviceRecord}
            rows={page.items}
            next={page.next}
            selected={selected}
            controls={selected && <RemoveDeviceButton device={selected} />}
            header={deviceId && !selected && (
              <p role="status" className="px-3 pt-3 text-xs text-fg-muted @min-[720px]:px-[22px]">
                This device isn’t on this page. It may be on an older page or removed.{" "}
                <a className="underline" href={href("devices", "", "")}>Go to the latest devices</a>
              </p>
            )}
            toolbar={page.items.length > 0 && (
              <a className={buttonVariants({ variant: "secondary" })} href={href("machines")}>Machines</a>
            )}
          />
        )
      }}
    </QueryState>
  )
}
