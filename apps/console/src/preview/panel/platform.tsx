/**
 * The panel's Platform section: controls that put platform records into any state, each through an action from
 * `actions/platform.ts`.
 * @stability unstable
 * @since 0.0.1
 */
import { Group } from "@envoyos/preview/PanelControls"

/**
 * The Platform section.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function PlatformSection() {
  return (
    <Group title="Platform">
      <p className="text-xs text-fg-muted">Nothing to change here yet.</p>
    </Group>
  )
}
