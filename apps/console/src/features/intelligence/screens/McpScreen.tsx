import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { McpClientDialog } from "../components/McpClientDialog.tsx"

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
          <McpClientDialog />
        </div>
      )}
      <div className="min-h-0 flex-1">
        <ResourceList
          layout="catalog"
          caption={(row) => {
            return [row.section, row.app, row.access ?? row.clientName]
          }}
        />
      </div>
    </div>
  )
}
