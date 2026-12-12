import { ResourceList } from "../../../components/ResourceList.tsx"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CacheScreen() {
  return <ResourceList layout="metrics" caption={(row) => [row.source]} />
}
