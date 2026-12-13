import { Collection } from "../../../components/Collection.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

/** @stability unstable */
export function IntegrationsScreen() {
  return <Collection {...useScreen()} />
}
