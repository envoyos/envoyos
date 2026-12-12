import { ResourceList } from "../../../components/ResourceList.tsx"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MachinesScreen() {
  return <ResourceList layout="catalog" caption={(row) => [row.host, row.version]} />
}
