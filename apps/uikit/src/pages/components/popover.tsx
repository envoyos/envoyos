/**
 * The Popover page of the UI kit catalog. Content anchored to its trigger.
 * @stability unstable
 * @since 0.0.1
 */
import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { TextLink } from "../../docs/text-link.tsx"
import Basic, { source as basicSource } from "../../examples/popover/Basic.tsx?example"
import InlineEditing, { source as inlineEditingSource } from "../../examples/popover/InlineEditing.tsx?example"
import OpenOnHover, { source as openOnHoverSource } from "../../examples/popover/OpenOnHover.tsx?example"
import WithArrow, { source as withArrowSource } from "../../examples/popover/WithArrow.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Popover",
  group: "Overlays",
  order: 4,
  lead: "Content anchored to its trigger.",
  uses: ["@ui-sdk/react/popover"]
}

const PROPS = [
  {
    name: "presentation",
    type: "\"popover\" | \"sheet\" | \"auto\"",
    default: "\"auto\"",
    description: "Sheet on small touch screens."
  },
  {
    name: "openOnHover",
    type: "boolean",
    default: "false",
    description: "Open when the pointer rests on the trigger."
  },
  {
    name: "modal",
    type: "boolean | \"trap-focus\"",
    default: "false",
    description: "Trap focus and make the page inert."
  },
  {
    name: "side / align",
    type: "Side / Align",
    default: "\"bottom\" / \"center\"",
    description: "On PopoverContent: where it opens."
  },
  {
    name: "sideOffset",
    type: "number",
    default: "8",
    description: "On PopoverContent: gap to the trigger."
  },
  {
    name: "arrow",
    type: "boolean",
    default: "false",
    description: "On PopoverContent: a pointer toward the trigger."
  },
  {
    name: "showClose",
    type: "boolean",
    default: "false",
    description: "On PopoverContent: a small corner close button."
  }
] as const

/**
 * Renders the Popover page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function PopoverPage() {
  return (
    <>
      <Section title="Basic">
        <Preview code={basicSource}>
          <Basic />
        </Preview>
      </Section>

      <Section title="With an arrow">
        <Preview code={withArrowSource}>
          <WithArrow />
        </Preview>
      </Section>

      <Section title="Inline editing">
        <Preview code={inlineEditingSource}>
          <InlineEditing />
        </Preview>
        <Note>
          For a form with validation and error messages, follow the{" "}
          <TextLink section="components" slug="form">Form</TextLink> page.
        </Note>
      </Section>

      <Section title="Open on hover">
        <Preview code={openOnHoverSource}>
          <OpenOnHover />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
