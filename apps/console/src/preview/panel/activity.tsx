/**
 * The panel's Activity section: controls that put activity records into any state, each through an action from
 * `actions/activity.ts`.
 * @stability unstable
 * @since 0.0.1
 */
import { Group } from "@envoyos/preview/PanelControls"

/**
 * The Activity section.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ActivitySection() {
  return (
    <Group title="Activity">
      <p className="text-xs text-fg-muted">Nothing to change here yet.</p>
    </Group>
  )
}
