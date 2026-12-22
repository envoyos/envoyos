/**
 * The Launcher page of the UI kit catalog. Search destinations, use the arrow keys to move and press Enter to open a
 * page.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, Section } from "../../docs/kit.tsx"
import DestinationPicker, {
  source as destinationPickerSource
} from "../../examples/launcher/DestinationPicker.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Launcher",
  group: "Navigation",
  order: 7,
  lead: "Search destinations, use the arrow keys to move and press Enter to open a page."
}

/**
 * Renders the Launcher page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function LauncherPage() {
  return (
    <Section title="Destination picker">
      <Preview code={destinationPickerSource}>
        <DestinationPicker />
      </Preview>
    </Section>
  )
}
