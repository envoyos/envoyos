import { Collection } from "../../../components/Collection.tsx"
import Operations from "../../../components/Operations.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

/**
 * Browse integrations with virtual scrolling and direct record links.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function IntegrationsScreen() {
  const screen = useScreen()
  if (!screen.rows.length) return <Collection {...screen} />
  return <Operations rows={screen.rows} name={screen.name} link={(id) => screen.href("integrations", id)} />
}
