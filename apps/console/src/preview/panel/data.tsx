/**
 * The panel's Data section: controls that put data records into any state, each through an action from
 * `actions/data.ts`.
 * @stability unstable
 * @since 0.0.1
 */
import { Group } from "@envoyos/preview/PanelControls"

/**
 * The Data section.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DataSection() {
  return (
    <Group title="Data">
      <p className="text-xs text-fg-muted">Nothing to change here yet.</p>
    </Group>
  )
}
