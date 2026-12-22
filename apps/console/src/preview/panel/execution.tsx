/**
 * The panel's Execution section: controls that put execution records into any state, each through an action from
 * `actions/execution.ts`.
 * @stability unstable
 * @since 0.0.1
 */
import { Group } from "@envoyos/preview/PanelControls"

/**
 * The Execution section.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ExecutionSection() {
  return (
    <Group title="Execution">
      <p className="text-xs text-fg-muted">Nothing to change here yet.</p>
    </Group>
  )
}
