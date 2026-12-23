/**
 * The Select page of the UI kit catalog. Pick one or more values from a list.
 * @stability unstable
 * @since 0.0.1
 */
import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Basic, { source as basicSource } from "../../examples/select/Basic.tsx?example"
import Groups, { source as groupsSource } from "../../examples/select/Groups.tsx?example"
import LongOptions, { source as longOptionsSource } from "../../examples/select/LongOptions.tsx?example"
import SearchMultiple, { source as searchMultipleSource } from "../../examples/select/SearchMultiple.tsx?example"
import Sizes, { source as sizesSource } from "../../examples/select/Sizes.tsx?example"
import States, { source as statesSource } from "../../examples/select/States.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Select",
  group: "Forms",
  order: 16,
  lead: "Pick one or more values from a list.",
  uses: ["@ui-sdk/react/select", "motion"]
}

const PROPS = [
  {
    name: "value / defaultValue",
    type: "T | T[] | null",
    description: "The selected value, or values with multiple."
  },
  {
    name: "onValueChange",
    type: "(value, details) => void",
    description: "Runs when a choice, reset or controller changes the value."
  },
  {
    name: "placeholder",
    type: "string",
    description: "Shown in the trigger while nothing is chosen."
  },
  {
    name: "multiple",
    type: "boolean",
    default: "false",
    description: "Choose several; the list stays open as items toggle."
  },
  {
    name: "presentation",
    type: "\"popover\" | \"sheet\" | \"auto\"",
    default: "\"popover\"",
    description: "A sheet slides up on small touch screens with auto."
  },
  {
    name: "size",
    type: "\"sm\" | \"md\" | \"lg\"",
    default: "\"md\"",
    description: "On SelectTrigger: 24, 32 or 40px tall. md and lg grow to 44px on touch screens."
  },
  { name: "icon", type: "ReactNode", description: "On SelectItem: a leading icon or logo." },
  { name: "disabled", type: "boolean", description: "On Select or a SelectItem." }
] as const

/**
 * Renders the Select page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function SelectPage() {
  return (
    <>
      <Section title="Basic">
        <Preview height="lg" code={basicSource}>
          <Basic />
        </Preview>
      </Section>

      <Section title="Groups">
        <Preview height="lg" code={groupsSource}>
          <Groups />
        </Preview>
      </Section>

      <Section title="Search and multiple">
        <Preview height="lg" code={searchMultipleSource}>
          <SearchMultiple />
        </Preview>
      </Section>

      <Section title="States">
        <Preview height="lg" code={statesSource}>
          <States />
        </Preview>
      </Section>

      <Section title="Long options">
        <Preview height="lg" code={longOptionsSource}>
          <LongOptions />
        </Preview>
      </Section>

      <Section title="Sizes">
        <Preview height="lg" code={sizesSource}>
          <Sizes />
        </Preview>
      </Section>

      <Section title="Guidance">
        <Note tone="do">
          Explain a disabled option where people meet it, like Whiteboard here, in its own words: “Soon”.
        </Note>
        <Note tone="dont">
          Don't use a select for two options. A segmented control shows both at once.
        </Note>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
