/**
 * Worker limits and execution history.
 * @stability unstable
 * @since 0.0.1
 */
import { useScreen } from "../../../hooks/useScreen.ts"
import { MachineActivity } from "../components/MachineActivity.tsx"

/**
 * Compare the approved ceiling with the worker's reported capacity.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MachineScreen() {
  const { selected } = useScreen()

  return selected ? <MachineActivity worker={selected} /> : null
}
