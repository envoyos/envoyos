import { ResourceList } from "../../../components/ResourceList.tsx"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function UsageScreen() {
  return <ResourceList layout="volume" caption={(row) => [row.section, row.provider, row.app]} />
}
