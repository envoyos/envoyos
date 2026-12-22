/**
 * The Typography page of the UI kit catalog. Headings, body text and prose styles.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import ProseSummary, { source as proseSummarySource } from "../../examples/typography/ProseSummary.tsx?example"
import QuotesAndLists, { source as quotesAndListsSource } from "../../examples/typography/QuotesAndLists.tsx?example"
import Scale, { source as scaleSource } from "../../examples/typography/Scale.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Typography",
  group: "Display",
  order: 3,
  lead: "Headings, body text and prose styles.",
  uses: []
}

const COLUMNS = ["Style", "Size / leading", "Weight", "Notes"] as const

const ROWS = [
  { name: "h1", type: "36/42, 44/50 from sm", default: "600", description: "Inter, −3.2% tracking, balanced." },
  { name: "h2", type: "28/34", default: "600", description: "Inter, −2.6%." },
  { name: "h3", type: "22/28", default: "600", description: "Inter, −2%." },
  { name: "h4", type: "17/24", default: "600", description: "Inter, −1.4%." },
  { name: "lead", type: "19/29", default: "400", description: "Muted, for the line under a title." },
  { name: "p", type: "16/26", default: "400", description: "Body text; wraps without orphans." },
  { name: "large", type: "17/24", default: "600", description: "A short emphasized line." },
  { name: "small", type: "13/18", default: "500", description: "Meta text, like timestamps." },
  { name: "muted", type: "14/20", default: "400", description: "Secondary text in fg-subtle." },
  { name: "code", type: "0.875em", default: "500", description: "Monospace on a tinted field." }
] as const

/**
 * Renders the Typography page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function TypographyPage() {
  return (
    <>
      <Section title="Scale">
        <Preview className="items-stretch justify-start" code={scaleSource}>
          <Scale />
        </Preview>
      </Section>

      <Section title="Quotes and lists">
        <Preview className="items-stretch justify-start" code={quotesAndListsSource}>
          <QuotesAndLists />
        </Preview>
      </Section>

      <Section title="Prose">
        <Preview className="items-stretch justify-start" code={proseSummarySource}>
          <ProseSummary />
        </Preview>
      </Section>

      <Section title="Styles">
        <PropsTable rows={ROWS} columns={COLUMNS} />
      </Section>
    </>
  )
}
