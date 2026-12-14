import { Collection } from "../../../components/Collection.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

/** @stability unstable */
export function IntegrationsScreen() {
  const screen = useScreen()
  const items = screen.rows.map((item) => ({ ...item, access: item.approval ? "Approval required" : "Granted reads" }))

  return <Collection {...screen} rows={items} />
}
