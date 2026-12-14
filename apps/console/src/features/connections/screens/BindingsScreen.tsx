import { ResourceList } from "../../../components/ResourceList.tsx"
import { BindingDialog } from "../components/BindingDialog.tsx"
import { ConnectionHeader } from "../components/ConnectionHeader.tsx"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BindingsScreen() {
  return (
    <ResourceList
      header={
        <ConnectionHeader title="Application grants" label="Grant access">
          {(close) => <BindingDialog close={close} />}
        </ConnectionHeader>
      }
    />
  )
}
