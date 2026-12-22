/**
 * The Combobox page of the UI kit catalog. Type to narrow a list, then pick.
 * @stability unstable
 * @since 0.0.1
 */
import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Basic, { source as basicSource } from "../../examples/combobox/Basic.tsx?example"
import Disabled, { source as disabledSource } from "../../examples/combobox/Disabled.tsx?example"
import Groups, { source as groupsSource } from "../../examples/combobox/Groups.tsx?example"
import ManyOptions, { source as manyOptionsSource } from "../../examples/combobox/ManyOptions.tsx?example"
import Multiple, { source as multipleSource } from "../../examples/combobox/Multiple.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Combobox",
  group: "Forms",
  order: 17,
  lead: "Type to narrow a list, then pick.",
  uses: ["@ui-sdk/react/combobox", "motion"]
}

const PROPS = [
  {
    name: "value / defaultValue",
    type: "T | T[] | null",
    description: "The chosen value, or values with multiple."
  },
  {
    name: "multiple",
    type: "boolean",
    default: "false",
    description: "Each choice toggles a chip; the list stays open."
  },
  {
    name: "itemToLabel",
    type: "(value) => string",
    description: "Labels for values whose items aren't rendered yet."
  },
  {
    name: "filter",
    type: "\"contains\" | \"startsWith\" | fn | false",
    default: "\"contains\"",
    description: "How typing narrows the list."
  },
  { name: "maxSelected", type: "number", description: "Disables unselected items once reached." },
  {
    name: "autoHighlight",
    type: "boolean",
    description: "Highlight the first match as you type, so Enter picks it."
  },
  {
    name: "allowCustomValue",
    type: "boolean",
    default: "false",
    description: "Keep typed text that matches no item."
  }
] as const

/**
 * Renders the Combobox page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function ComboboxPage() {
  return (
    <>
      <Section title="Basic">
        <Preview height="lg" code={basicSource}>
          <Basic />
        </Preview>
      </Section>

      <Section title="Multiple">
        <Preview height="lg" code={multipleSource}>
          <Multiple />
        </Preview>
      </Section>

      <Section title="Many options">
        <Preview height="lg" code={manyOptionsSource}>
          <ManyOptions />
        </Preview>
      </Section>

      <Section title="Disabled">
        <Preview code={disabledSource}>
          <Disabled />
        </Preview>
      </Section>

      <Section title="Groups">
        <Preview height="lg" code={groupsSource}>
          <Groups />
        </Preview>
      </Section>

      <Section title="Guidance">
        <Note tone="do">
          Use a combobox once a list passes about seven items, or when people know what they're looking for.
        </Note>
        <Note tone="dont">
          Don't use it for free text with suggestions. That's an autocomplete: the value is what was typed.
        </Note>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
