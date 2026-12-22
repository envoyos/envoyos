/**
 * The Item page of the UI kit catalog. A row with media, a title, a line under it and actions.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Group, { source as groupSource } from "../../examples/item/Group.tsx?example"
import OneItem, { source as oneItemSource } from "../../examples/item/OneItem.tsx?example"
import Sizes, { source as sizesSource } from "../../examples/item/Sizes.tsx?example"
import Variants, { source as variantsSource } from "../../examples/item/Variants.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Item",
  group: "Display",
  order: 8,
  lead: "A row with media, a title, a line under it and actions."
}

const PROPS = [
  { name: "media", type: "ReactNode", description: "Avatar, icon or image on the left." },
  { name: "title", type: "ReactNode", description: "One line, truncated." },
  { name: "description", type: "ReactNode", description: "Muted line under the title." },
  { name: "actions", type: "ReactNode", description: "Badges, values or buttons on the right." },
  {
    name: "variant",
    type: "\"plain\" | \"outline\" | \"card\" | \"muted\"",
    default: "\"plain\"",
    description: "Surface."
  },
  {
    name: "size",
    type: "\"sm\" | \"md\" | \"lg\"",
    default: "\"md\"",
    description: "48, 56 or 72px minimum height."
  },
  {
    name: "interactive",
    type: "boolean",
    default: "false",
    description: "Hover and pressed states. Pair with ItemLink."
  },
  {
    name: "ItemLink",
    type: "a",
    description: "The title as a link covering the row."
  }
] as const

/**
 * Renders the Item page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function ItemPage() {
  return (
    <>
      <Section title="Variants">
        <Preview height="xl" code={variantsSource}>
          <Variants />
        </Preview>
      </Section>

      <Section title="Sizes">
        <Preview code={sizesSource}>
          <Sizes />
        </Preview>
      </Section>

      <Section title="Group">
        <Preview code={groupSource}>
          <Group />
        </Preview>
      </Section>

      <Section title="One item">
        <Preview code={oneItemSource}>
          <OneItem />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
