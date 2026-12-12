import { ResourceList } from "../../../components/ResourceList.tsx"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DeploymentsScreen() {
  return <ResourceList layout="timeline" caption={(row) => [row.revision, row.version]} />
}
