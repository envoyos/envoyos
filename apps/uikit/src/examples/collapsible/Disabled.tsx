/**
 * Collapsible example: a collapsible that the workspace has locked.
 * @stability unstable
 * @since 0.0.1
 */
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@envoyos/ui/collapsible"

/**
 * A collapsible that the workspace has locked.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Disabled() {
  return (
    <Collapsible disabled>
      <CollapsibleTrigger>Advanced, locked by your workspace</CollapsibleTrigger>
      <CollapsiblePanel>Hidden.</CollapsiblePanel>
    </Collapsible>
  )
}
