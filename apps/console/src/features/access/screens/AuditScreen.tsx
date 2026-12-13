import { Collection } from "../../../components/Collection.tsx"
import Operations from "../../../components/Operations.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

/**
 * Browse audit with virtual scrolling and direct record links.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AuditScreen() {
  const screen = useScreen()
  return (
    <Collection {...screen}>
      {(rows) => <Operations rows={rows} name={screen.name} link={(id) => screen.href("audit", id)} />}
    </Collection>
  )
}
