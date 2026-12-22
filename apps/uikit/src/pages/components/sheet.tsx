import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import LongContent, { source as longContentSource } from "../../examples/sheet/LongContent.tsx?example"
import Sides, { source as sidesSource } from "../../examples/sheet/Sides.tsx?example"
import Widths, { source as widthsSource } from "../../examples/sheet/Widths.tsx?example"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Sheet",
  group: "Overlays",
  order: 5,
  lead: "A panel that slides in from an edge.",
  uses: ["@ui-sdk/react/drawer"]
}

const PROPS = [
  {
    name: "Sheet side",
    type: "\"right\" | \"left\" | \"top\" | \"bottom\" | \"start\" | \"end\"",
    default: "\"right\"",
    description: "The edge it slides from."
  },
  {
    name: "SheetContent size",
    type: "\"sm\" | \"md\" | \"lg\"",
    default: "\"md\"",
    description: "Width of side sheets."
  },
  { name: "SheetContent showClose", type: "boolean", default: "true", description: "The corner close button." },
  { name: "SheetContent grip", type: "boolean", default: "false", description: "Drawer's grabber, for bottom sheets." },
  {
    name: "SheetClose block",
    type: "boolean",
    default: "false",
    description: "Stack footer buttons on bottom sheets."
  }
] as const

export default function SheetPage() {
  return (
    <>
      <Section title="Sides">
        <Preview height="lg" code={sidesSource}>
          <Sides />
        </Preview>
        <Note>
          To validate fields, such as an email address, follow the <a href="/components/form">Form</a> page.
        </Note>
      </Section>

      <Section title="Widths">
        <Preview code={widthsSource}>
          <Widths />
        </Preview>
      </Section>

      <Section title="Long content">
        <Preview code={longContentSource}>
          <LongContent />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
