import { RelatedActivity } from "../../../components/RelatedActivity.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function StorageScreen() {
  const { selected: row, operator, view, href } = useScreen()

  return (
    <ResourceList layout="volume" caption={(row) => [row.app]}>
      {row && typeof row.app === "string" && (
        <div className="mt-5">
          <RelatedActivity
            page="uploads"
            view={view}
            href={href}
            operator={operator}
            match={(upload) => upload.app === row.app}
          />
        </div>
      )}
    </ResourceList>
  )
}
