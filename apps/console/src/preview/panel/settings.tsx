/**
 * The panel's Settings section: controls that put settings records into any state, each through an action from
 * `actions/settings.ts`.
 * @stability unstable
 * @since 0.0.1
 */
import { Group } from "@envoyos/preview/PanelControls"

/**
 * The Settings section.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SettingsSection() {
  return (
    <Group title="Settings">
      <p className="text-xs text-fg-muted">Nothing to change here yet.</p>
    </Group>
  )
}
