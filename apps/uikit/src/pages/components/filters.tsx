/**
 * The Filters and display page of the UI kit catalog. Filter a collection, edit a condition and change how the
 * results appear.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Collection, { source as collectionSource } from "../../examples/filters/Collection.tsx?example"
import MultiSelect, { source as multiSelectSource } from "../../examples/filters/MultiSelect.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Filters and display",
  group: "Menus",
  order: 2,
  lead: "Filter a collection, edit a condition and change how the results appear."
}

const PROPS = [
  {
    name: "label / options / value / onValueChange",
    type: "string / MenuOption[] / string[] / (next) => void",
    description: "On FilterMenu and FilterChoices: the field, its options and the selected values."
  },
  {
    name: "all",
    type: "string",
    description: "On FilterMenu: the trigger text with nothing selected, such as \"All teams\"."
  },
  {
    name: "renderOption",
    type: "(option) => ReactNode",
    description: "Draws an option, such as a status mark before its label."
  },
  {
    name: "selectedFirst",
    type: "boolean",
    default: "false",
    description: "On FilterChoices: list the selected options first, for editing a filter."
  },
  {
    name: "excluded / onExclude",
    type: "boolean / (excluded) => void",
    description: "On FilterChip: switch between is and is not."
  },
  {
    name: "summary / onRemove",
    type: "ReactNode / () => void",
    description: "On FilterChip: what the chip shows, and what its remove button does."
  },
  {
    name: "positive / negative",
    type: "string",
    default: "\"is\" / \"is not\"",
    description: "On FilterChip: the words for each side of the switch."
  },
  {
    name: "secondary",
    type: "boolean",
    default: "false",
    description: "On AddFilterMenu: the small plus that follows existing chips."
  },
  {
    name: "changed / onReset",
    type: "boolean / () => void",
    description: "On DisplayMenu: show a dot and a Reset button while the view differs from its default."
  },
  {
    name: "board / timeline",
    type: "boolean",
    default: "true",
    description: "On LayoutPicker: turn a layout off when the collection has no field for it."
  },
  {
    name: "hidden",
    type: "string[]",
    description: "On PropertyPicker: the properties turned off."
  },
  {
    name: "raised",
    type: "boolean",
    default: "false",
    description: "On ViewMenu: a raised field for display settings."
  }
] as const

/**
 * Renders the Filters and display page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function FiltersPage() {
  return (
    <>
      <Section title="Collection controls">
        <Preview height="xl" code={collectionSource}>
          <Collection />
        </Preview>
      </Section>

      <Section title="Search and select multiple values">
        <Preview code={multiSelectSource}>
          <MultiSelect />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
