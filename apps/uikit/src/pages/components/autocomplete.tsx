/**
 * The Autocomplete page of the UI kit catalog. Free text with suggestions.
 * @stability unstable
 * @since 0.0.1
 */
import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Basic, { source as basicSource } from "../../examples/autocomplete/Basic.tsx?example"
import Groups, { source as groupsSource } from "../../examples/autocomplete/Groups.tsx?example"
import ManySuggestions, {
  source as manySuggestionsSource
} from "../../examples/autocomplete/ManySuggestions.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Autocomplete",
  group: "Forms",
  order: 19,
  lead: "Free text with suggestions.",
  uses: ["@ui-sdk/react/autocomplete", "motion"]
}

const PROPS = [
  { name: "value / defaultValue", type: "string", description: "The text in the input." },
  {
    name: "onValueChange",
    type: "(value, details) => void",
    description: "Runs as text is typed or a suggestion is picked."
  },
  {
    name: "filter",
    type: "\"contains\" | \"startsWith\" | fn | false",
    default: "\"contains\"",
    description: "How the text narrows suggestions."
  },
  {
    name: "search",
    type: "boolean",
    default: "true",
    description: "On AutocompleteInput: the leading glass."
  },
  {
    name: "clearable",
    type: "boolean",
    default: "true",
    description: "On AutocompleteInput: a clear button once there's text."
  },
  {
    name: "label / keywords",
    type: "string / string[]",
    description: "On AutocompleteItem: the text a pick puts in the field, and more words to match."
  },
  {
    name: "hint",
    type: "ReactNode",
    description: "On AutocompleteItem: trailing detail, like an email address."
  }
] as const

/**
 * Renders the Autocomplete page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function AutocompletePage() {
  return (
    <>
      <Section title="Basic">
        <Preview height="lg" code={basicSource}>
          <Basic />
        </Preview>
      </Section>

      <Section title="Groups and icons">
        <Preview height="lg" code={groupsSource}>
          <Groups />
        </Preview>
      </Section>

      <Section title="Many suggestions">
        <Preview height="lg" code={manySuggestionsSource}>
          <ManySuggestions />
        </Preview>
      </Section>

      <Section title="Guidance">
        <Note>
          Pick autocomplete when any text is valid and suggestions only save typing. When the value must be one of the
          items, use a combobox.
        </Note>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
