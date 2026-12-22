/**
 * The Card page of the UI kit catalog. A surface that groups related content.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Interactive, { source as interactiveSource } from "../../examples/card/Interactive.tsx?example"
import NameCards, { source as nameCardsSource } from "../../examples/card/NameCards.tsx?example"
import Project, { source as projectSource } from "../../examples/card/Project.tsx?example"
import Reveal, { source as revealSource } from "../../examples/card/Reveal.tsx?example"
import Surfaces, { source as surfacesSource } from "../../examples/card/Surfaces.tsx?example"
import WithActions, { source as withActionsSource } from "../../examples/card/WithActions.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Card",
  group: "Display",
  order: 1,
  lead: "A surface that groups related content.",
  uses: ["motion"]
}

const PROPS = [
  {
    name: "variant",
    type: "\"elevated\" | \"outline\" | \"flat\" | \"field\"",
    default: "\"elevated\"",
    description: "Card: surface and edge."
  },
  {
    name: "interactive",
    type: "boolean",
    default: "false",
    description: "Card: a shadow lift on hover and a focus ring."
  },
  { name: "name", type: "string", description: "NameCard: the title shown large." },
  {
    name: "color",
    type: "string",
    default: "panel",
    description: "NameCard: background color."
  },
  {
    name: "status",
    type: "ReactNode",
    description: "NameCard: top-right chip, usually a Badge."
  },
  { name: "count", type: "number", description: "NameCard: a count, bottom right." },
  { name: "countLabel", type: "string", default: "\"members\"", description: "NameCard: the word after the count." },
  {
    name: "reveal",
    type: "boolean",
    default: "false",
    description: "NameCard: flips up with a shine, once."
  }
] as const

/**
 * Renders the Card page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function CardPage() {
  return (
    <>
      <Section title="Surfaces">
        <Preview height="lg" code={surfacesSource}>
          <Surfaces />
        </Preview>
      </Section>

      <Section
        title="Interactive"
        lead="Use cardVariants on a real link or button."
      >
        <Preview code={interactiveSource}>
          <Interactive />
        </Preview>
      </Section>

      <Section title="With actions">
        <Preview code={withActionsSource}>
          <WithActions />
        </Preview>
      </Section>

      <Section title="Project">
        <Preview height="lg" code={projectSource}>
          <Project />
        </Preview>
      </Section>

      <Section title="Name card">
        <Preview height="lg" code={nameCardsSource}>
          <NameCards />
        </Preview>
      </Section>

      <Section
        title="Reveal"
        lead="For a moment worth marking, like creating a workspace."
      >
        <Preview height="xl" code={revealSource}>
          <Reveal />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
