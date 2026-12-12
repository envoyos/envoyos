import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { TideClientDialog } from "../components/TideClientDialog.tsx"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function McpScreen() {
  const { selected } = useScreen()

  return (
    <div className="flex h-full flex-col">
      {!selected && (
        <div className="flex justify-end px-4 pt-3">
          <TideClientDialog />
        </div>
      )}
      <div className="min-h-0 flex-1">
        <ResourceList
          layout="catalog"
          caption={(row) => {
            const access = row.native === "write"
              ? "Read and write"
              : row.native === "read"
              ? "Read only"
              : row.clientName

            return [row.section, row.app, access]
          }}
        />
      </div>
    </div>
  )
}
