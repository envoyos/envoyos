/**
 * The Kbd page of the UI kit catalog. A key cap for shortcuts.
 * @stability unstable
 * @since 0.0.1
 */
import { Kbd } from "@envoyos/ui/kbd"

import { Note, Preview, PropsTable, Section, Specimen } from "../../docs/kit.tsx"
import { TextLink } from "../../docs/text-link.tsx"
import Combinations, { source as combinationsSource } from "../../examples/kbd/Combinations.tsx?example"
import InButton, { source as inButtonSource } from "../../examples/kbd/InButton.tsx?example"
import LiveKeys, { source as liveKeysSource } from "../../examples/kbd/LiveKeys.tsx?example"
import ShortcutList, { source as shortcutListSource } from "../../examples/kbd/ShortcutList.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Kbd",
  group: "Actions",
  order: 3,
  lead: "A key cap for shortcuts."
}

const PROPS = [
  {
    name: "variant",
    type: "\"cap\" | \"soft\" | \"dark\"",
    default: "\"cap\"",
    description: "Dark sits on an ink fill, like a primary button, in either theme."
  },
  {
    name: "size",
    type: "\"sm\" | \"md\" | \"lg\"",
    default: "\"md\"",
    description: "20, 24 or 28px tall."
  },
  { name: "KbdGroup", type: "component", description: "Spaces a combination of keys." }
] as const

/**
 * Renders the Kbd page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function KbdPage() {
  return (
    <>
      <Section title="Keys and combinations">
        <Preview height="sm" code={combinationsSource}>
          <Combinations />
        </Preview>
        <Note tone="do">
          Write a key the same way on every platform. For a shortcut with a modifier, give the control{" "}
          <TextLink section="components" slug="tooltip">Tooltip</TextLink>{" "}
          shortcut="mod+k", which formats the keys for the reader's platform.
        </Note>
      </Section>

      <Section title="Variants and sizes">
        <Preview height="sm">
          <Specimen label="cap">
            <Kbd>K</Kbd>
          </Specimen>
          <Specimen label="soft">
            <Kbd variant="soft">K</Kbd>
          </Specimen>
          <Specimen label="dark, on ink">
            <span className="inline-flex items-center gap-2 rounded-md bg-ink py-1.5 pr-1.5 pl-3 text-sm font-medium text-on-ink">
              Search
              <Kbd variant="dark">/</Kbd>
            </span>
          </Specimen>
          <Specimen label="cap, on card">
            <span className="rounded-md bg-bg-2 p-2 shadow-card">
              <Kbd>Esc</Kbd>
            </span>
          </Specimen>
          <Specimen label="sm">
            <Kbd size="sm">K</Kbd>
          </Specimen>
          <Specimen label="lg">
            <Kbd size="lg">K</Kbd>
          </Specimen>
        </Preview>
      </Section>

      <Section title="In a button">
        <Preview height="sm" code={inButtonSource}>
          <InButton />
        </Preview>
      </Section>

      <Section title="Shortcut list">
        <Preview code={shortcutListSource}>
          <ShortcutList />
        </Preview>
      </Section>

      <Section title="Live keys">
        <Preview height="sm" code={liveKeysSource}>
          <LiveKeys />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
