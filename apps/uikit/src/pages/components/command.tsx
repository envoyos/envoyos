/**
 * The Command page of the UI kit catalog. A searchable palette of commands.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Inline, { source as inlineSource } from "../../examples/command/Inline.tsx?example"
import Palette, { source as paletteSource } from "../../examples/command/Palette.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Command",
  group: "Menus",
  order: 5,
  lead: "A searchable palette of commands.",
  uses: ["@ui-sdk/react/command", "@ui-sdk/react/dialog", "motion"]
}

const PROPS = [
  {
    name: "onAction",
    type: "(value, details) => unknown",
    description: "On Command: runs the chosen command."
  },
  {
    name: "filter",
    type: "\"fuzzy\" | \"contains\" | \"startsWith\" | fn",
    default: "\"fuzzy\"",
    description: "On Command: how typing narrows the list."
  },
  {
    name: "autoHighlight",
    type: "boolean",
    description: "On Command: highlight the best match so Enter runs it."
  },
  {
    name: "label",
    type: "string",
    description: "On CommandItem: the text the search matches, when the content is more than plain text."
  },
  {
    name: "keywords",
    type: "string[]",
    description: "On CommandItem: extra words the search matches."
  },
  {
    name: "shortcut (item)",
    type: "string",
    description: "On CommandItem: runs it, and shows the keys."
  },
  { name: "icon", type: "ReactNode", description: "On CommandItem: shown in a 28px tile." },
  {
    name: "shortcut (dialog)",
    type: "string",
    default: "\"mod+k\"",
    description: "On CommandDialog: opens the palette from anywhere. The trigger shows it for the reader's platform."
  }
] as const

/**
 * Renders the Command page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function CommandPage() {
  return (
    <>
      <Section title="Palette" lead="Open it from the trigger or the shortcut it shows.">
        <Preview code={paletteSource}>
          <Palette />
        </Preview>
      </Section>

      <Section title="Inline">
        <Preview code={inlineSource} height="xl">
          <Inline />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
