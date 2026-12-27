/**
 * In-flight reservations and recent processing attempts, without exposing file contents.
 * @stability unstable
 * @since 0.0.1
 */
import { Inspector } from "../../../components/Inspector.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { uploadsAtom } from "../atoms/uploads.ts"
import { UploadsSkeleton } from "../components/DataSkeletons.tsx"
import { NextPage } from "../components/NextPage.tsx"
import { UploadActivityList } from "../components/UploadActivityList.tsx"
import { UploadRecord, uploadRecord } from "../components/UploadRecord.tsx"

/**
 * Uploads of this page, or the one the URL opens.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function UploadsScreen() {
  const screen = useScreen()

  return (
    <QueryState atom={uploadsAtom(screen.view.before)} name="uploads" pending={<UploadsSkeleton />}>
      {(page) => {
        const selected = screen.view.id ? page.items.find((row) => row.id === screen.view.id) : undefined
        if (selected) {
          return (
            <Inspector key={selected.id} fullPage {...screen} row={selected} record={uploadRecord}>
              <UploadRecord row={selected} />
            </Inspector>
          )
        }

        return (
          <>
            <UploadActivityList rows={page.items} />
            <NextPage page="uploads" next={page.next} />
          </>
        )
      }}
    </QueryState>
  )
}
