/**
 * The Alert page of the UI kit catalog. An inline banner for something to know before acting.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import LongContent, { source as longContentSource } from "../../examples/alert/LongContent.tsx?example"
import Tones, { source as tonesSource } from "../../examples/alert/Tones.tsx?example"
import WithAction, { source as withActionSource } from "../../examples/alert/WithAction.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Alert",
  group: "Feedback",
  order: 2,
  lead: "An inline banner for something to know before acting."
}

const PROPS = [
  {
    name: "tone",
    type: "\"neutral\" | \"info\" | \"success\" | \"warning\" | \"danger\"",
    default: "\"neutral\"",
    description: "Color, icon and live-region urgency."
  },
  { name: "title", type: "ReactNode", description: "Bold first line." },
  { name: "icon", type: "ReactNode | false", description: "Replaces the tone icon, or hides it." },
  { name: "action", type: "ReactNode", description: "A button on the right." },
  {
    name: "announce",
    type: "boolean",
    default: "false",
    description: "Makes it a live region, for an alert that appears after load. Danger interrupts; other tones wait."
  }
] as const

/**
 * Renders the Alert page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function AlertPage() {
  return (
    <>
      <Section title="Tones">
        <Preview height="xl" code={tonesSource}>
          <Tones />
        </Preview>
      </Section>

      <Section title="With an action">
        <Preview code={withActionSource}>
          <WithAction />
        </Preview>
      </Section>

      <Section title="Long content and icons">
        <Preview height="xl" code={longContentSource}>
          <LongContent />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
