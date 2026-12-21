/**
 * Transfers and file activity for one application's storage.
 * @stability unstable
 * @since 0.0.1
 */
import { useParams } from "@tanstack/react-router"

import { RelatedActivity } from "../../../components/RelatedActivity.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { RecentUploads } from "../components/RecentUploads.tsx"

/**
 * The application's recent uploads and its object events.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function StorageAppScreen() {
  const screen = useScreen()
  const { appId } = useParams({ from: "/_app/storage/$appId" })

  return (
    <div className="grid items-start gap-4 @min-[720px]:grid-cols-2">
      <RecentUploads scope={appId} />
      <RelatedActivity
        {...screen}
        page="events"
        label="File activity"
        match={(event) => event.app === appId && String(event.name).startsWith("object.")}
      />
    </div>
  )
}
