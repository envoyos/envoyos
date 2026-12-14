import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CredentialsScreen() {
  const { rows } = useScreen()
  const items = rows.map((row) => ({
    ...row,
    lastUse: row.lastUsedAt,
    created: row.createdAt,
    dependents: Array.isArray(row.dependents) ? row.dependents.join(", ") || "None" : undefined
  }))

  return <ResourceList rows={items} />
}
