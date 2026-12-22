/**
 * The panel's Access section: controls that put access records into any state, each through an action from
 * `actions/access.ts`.
 * @stability unstable
 * @since 0.0.1
 */
import { Group } from "@envoyos/preview/PanelControls"

/**
 * The Access section.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AccessSection() {
  return (
    <Group title="Access">
      <p className="text-xs text-fg-muted">Nothing to change here yet.</p>
    </Group>
  )
}
