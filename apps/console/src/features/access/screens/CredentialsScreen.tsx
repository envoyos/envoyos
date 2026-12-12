import { ResourceList } from "../../../components/ResourceList.tsx"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CredentialsScreen() {
  return <ResourceList layout="messages" caption={(row) => [row.service, row.purpose, row.version]} />
}
