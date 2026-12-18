/**
 * StorageApp details for the selected record.
 * @stability unstable
 * @since 0.0.1
 */
import { RelatedActivity } from "../../../components/RelatedActivity.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function StorageAppScreen() {
  const screen = useScreen()
  const row = screen.selected

  if (!row) return null

  return (
    <div className="grid items-start gap-4 @min-[720px]:grid-cols-2">
      <RelatedActivity
        {...screen}
        page="uploads"
        label="Transfers and processing"
        match={(upload) => (upload.scope ?? upload.app) === (row.id ?? row.app)}
      />
      <RelatedActivity
        {...screen}
        page="events"
        label="File activity"
        match={(event) => event.app === row.app && String(event.name).startsWith("object.")}
      />
    </div>
  )
}
