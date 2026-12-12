import { ResourceList } from "../../../components/ResourceList.tsx"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function WorkflowsScreen() {
  return <ResourceList layout="catalog" caption={(row) => [row.app, row.scope, row.group]} />
}
