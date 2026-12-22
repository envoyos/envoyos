/**
 * The panel's Intelligence section: controls that put intelligence records into any state, each through an action from
 * `actions/intelligence.ts`.
 * @stability unstable
 * @since 0.0.1
 */
import { Group } from "@envoyos/preview/PanelControls"

/**
 * The Intelligence section.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function IntelligenceSection() {
  return (
    <Group title="Intelligence">
      <p className="text-xs text-fg-muted">Nothing to change here yet.</p>
    </Group>
  )
}
