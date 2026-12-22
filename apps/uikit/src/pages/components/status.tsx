/**
 * The Status page of the UI kit catalog. Pair a colored symbol with a label in lists, cards and filters.
 * @stability unstable
 * @since 0.0.1
 */
import { Note, Preview, Section } from "../../docs/kit.tsx"
import InlineMarks, { source as inlineMarksSource } from "../../examples/status/InlineMarks.tsx?example"
import LabelsAndPills, { source as labelsAndPillsSource } from "../../examples/status/LabelsAndPills.tsx?example"
import Presence, { source as presenceSource } from "../../examples/status/Presence.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Status",
  group: "Feedback",
  order: 8,
  lead: "Pair a colored symbol with a label in lists, cards and filters."
}

/**
 * Renders the Status page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function StatusPage() {
  return (
    <>
      <Section title="Labels and pills">
        <Preview code={labelsAndPillsSource}>
          <LabelsAndPills />
        </Preview>
      </Section>

      <Section title="Presence" lead="Online, away and offline are presence kinds, drawn as a dot.">
        <Preview code={presenceSource}>
          <Presence />
        </Preview>
        <Note>
          Use these kinds for a person's presence instead of a local map from presence to badge tone. A Badge beside a
          mark takes its tone from <code>toneOf(kind)</code>.
        </Note>
      </Section>

      <Section title="Inline marks">
        <Preview code={inlineMarksSource}>
          <InlineMarks />
        </Preview>
      </Section>
    </>
  )
}
