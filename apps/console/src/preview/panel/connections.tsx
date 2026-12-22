/**
 * The panel's Connections section: controls that put connections records into any state, each through an action from
 * `actions/connections.ts`.
 * @stability unstable
 * @since 0.0.1
 */
import { Group } from "@envoyos/preview/PanelControls"

/**
 * The Connections section.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ConnectionsSection() {
  return (
    <Group title="Connections">
      <p className="text-xs text-fg-muted">Nothing to change here yet.</p>
    </Group>
  )
}
