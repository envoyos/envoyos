import { Preview, Section } from "../../docs/kit.tsx"
import DestinationPicker, {
  source as destinationPickerSource
} from "../../examples/launcher/DestinationPicker.tsx?example"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Launcher",
  group: "Navigation",
  order: 7,
  lead: "Search destinations, use the arrow keys to move and press Enter to open a page."
}

export default function LauncherPage() {
  return (
    <Section title="Destination picker">
      <Preview code={destinationPickerSource}>
        <DestinationPicker />
      </Preview>
    </Section>
  )
}
