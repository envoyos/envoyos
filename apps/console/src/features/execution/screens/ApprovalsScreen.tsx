import { ResourceList } from "../../../components/ResourceList.tsx"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApprovalsScreen() {
  return <ResourceList layout="messages" caption={(row) => [row.app]} />
}
