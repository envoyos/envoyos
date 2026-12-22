/**
 * The Pagination page of the UI kit catalog. Moves between pages of results.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Basic, { source as basicSource } from "../../examples/pagination/Basic.tsx?example"
import CenteredRow, { source as centeredRowSource } from "../../examples/pagination/CenteredRow.tsx?example"
import Controlled, { source as controlledSource } from "../../examples/pagination/Controlled.tsx?example"
import Edges, { source as edgesSource } from "../../examples/pagination/Edges.tsx?example"
import WithLabels, { source as withLabelsSource } from "../../examples/pagination/WithLabels.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Pagination",
  group: "Navigation",
  order: 5,
  lead: "Moves between pages of results.",
  uses: ["@ui-sdk/react/pagination", "motion"]
}

const PROPS = [
  { name: "page / defaultPage", type: "number", description: "The current page, from 1." },
  {
    name: "onPageChange",
    type: "(page, details) => void",
    description: "Runs when a page link or step is pressed."
  },
  { name: "pageCount", type: "number", description: "How many pages. Or pass total and pageSize." },
  {
    name: "siblings",
    type: "number",
    default: "1",
    description: "Pages shown on each side of the current one."
  },
  {
    name: "boundaries",
    type: "number",
    default: "1",
    description: "Pages always shown at each end."
  },
  {
    name: "getHref",
    type: "(page) => string",
    description: "Render real links."
  },
  {
    name: "labels",
    type: "boolean",
    default: "false",
    description: "Show Previous and Next beside the arrows."
  }
] as const

/**
 * Renders the Pagination page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function PaginationPage() {
  return (
    <>
      <Section title="Basic">
        <Preview height="sm" code={basicSource}>
          <Basic />
        </Preview>
      </Section>

      <Section title="With labels">
        <Preview height="sm" code={withLabelsSource}>
          <WithLabels />
        </Preview>
      </Section>

      <Section title="Edges">
        <Preview height="sm" code={edgesSource}>
          <Edges />
        </Preview>
      </Section>

      <Section title="In a centered row">
        <Preview height="sm" code={centeredRowSource}>
          <CenteredRow />
        </Preview>
      </Section>

      <Section title="Controlled">
        <Preview height="lg" code={controlledSource}>
          <Controlled />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
