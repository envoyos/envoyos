/**
 * The Empty page of the UI kit catalog. Shows the next step when there is nothing yet.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Compact, { source as compactSource } from "../../examples/empty/Compact.tsx?example"
import WithActions, { source as withActionsSource } from "../../examples/empty/WithActions.tsx?example"
import WithIcon, { source as withIconSource } from "../../examples/empty/WithIcon.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Empty",
  group: "Feedback",
  order: 6,
  lead: "Shows the next step when there is nothing yet."
}

const PROPS = [
  { name: "title", type: "ReactNode", description: "What's missing, in a few words." },
  { name: "description", type: "ReactNode", description: "Only if the fix isn't obvious." },
  {
    name: "illustration",
    type: "ReactNode",
    description: "A drawing such as <IllustrationProjects />, with left-aligned copy, in a full-page state."
  },
  { name: "icon", type: "ReactNode", description: "An icon in a soft circle, where it helps." },
  { name: "actions", type: "ReactNode", description: "The next step." }
] as const

/**
 * Renders the Empty page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function EmptyPage() {
  return (
    <>
      <Section title="With actions">
        <Preview height="xl" code={withActionsSource}>
          <WithActions />
        </Preview>
      </Section>

      <Section title="With an icon">
        <Preview height="xl" code={withIconSource}>
          <WithIcon />
        </Preview>
      </Section>

      <Section title="Compact">
        <Preview height="lg" code={compactSource}>
          <Compact />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
