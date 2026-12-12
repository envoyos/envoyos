import { ResourceList } from "../../../components/ResourceList.tsx"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function StorageScreen() {
  return <ResourceList layout="volume" caption={(row) => [row.app]} />
}
