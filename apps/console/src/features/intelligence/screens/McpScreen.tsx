import { ResourceList } from "../../../components/ResourceList.tsx"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function McpScreen() {
  return <ResourceList layout="catalog" caption={(row) => [row.section]} />
}
