/**
 * The panel's Observability section: controls that put observability records into any state, each through an action from
 * `actions/observability.ts`.
 * @stability unstable
 * @since 0.0.1
 */
import { Group } from "@envoyos/preview/PanelControls"

/**
 * The Observability section.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ObservabilitySection() {
  return (
    <Group title="Observability">
      <p className="text-xs text-fg-muted">Nothing to change here yet.</p>
    </Group>
  )
}
