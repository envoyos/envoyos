/**
 * The Timeline page of the UI kit catalog. A vertical feed of events.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Activity, { source as activitySource } from "../../examples/timeline/Activity.tsx?example"
import Setup, { source as setupSource } from "../../examples/timeline/Setup.tsx?example"
import Tones, { source as tonesSource } from "../../examples/timeline/Tones.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Timeline",
  group: "Display",
  order: 10,
  lead: "A vertical feed of events.",
  uses: ["@ui-sdk/react/timeline"]
}

const PROPS = [
  {
    name: "orientation",
    type: "\"vertical\" | \"horizontal\"",
    default: "\"vertical\"",
    description: "Timeline: which way events run."
  },
  { name: "feed", type: "boolean", description: "Timeline: announce as a feed of articles." },
  {
    name: "status",
    type: "\"complete\" | \"current\" | \"upcoming\"",
    description: "TimelineItem: styles marker and connector."
  },
  {
    name: "tone",
    type: "\"neutral\" | \"valid\" | \"accent\" | \"warning\" | \"danger\" | \"dot\"",
    default: "\"neutral\"",
    description: "TimelineMarker: color."
  },
  { name: "dateTime", type: "string", description: "TimelineTime: machine-readable date." }
] as const

/**
 * Renders the Timeline page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function TimelinePage() {
  return (
    <>
      <Section title="Activity">
        <Preview height="xl" code={activitySource}>
          <Activity />
        </Preview>
      </Section>

      <Section title="Status">
        <Preview code={setupSource}>
          <Setup />
        </Preview>
      </Section>

      <Section title="Tones">
        <Preview code={tonesSource}>
          <Tones />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
