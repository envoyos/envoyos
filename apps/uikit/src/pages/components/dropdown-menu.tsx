/**
 * The Dropdown menu page of the UI kit catalog. A menu of actions that opens from a trigger.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import AccountMenu, { source as accountMenuSource } from "../../examples/dropdown-menu/AccountMenu.tsx?example"
import Actions, { source as actionsSource } from "../../examples/dropdown-menu/Actions.tsx?example"
import Alignment, { source as alignmentSource } from "../../examples/dropdown-menu/Alignment.tsx?example"
import CheckboxesAndRadios, {
  source as checkboxesAndRadiosSource
} from "../../examples/dropdown-menu/CheckboxesAndRadios.tsx?example"
import DarkTone, { source as darkToneSource } from "../../examples/dropdown-menu/DarkTone.tsx?example"
import LongMenu, { source as longMenuSource } from "../../examples/dropdown-menu/LongMenu.tsx?example"
import Submenus, { source as submenusSource } from "../../examples/dropdown-menu/Submenus.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Dropdown menu",
  group: "Menus",
  order: 1,
  lead: "A menu of actions that opens from a trigger.",
  uses: ["@ui-sdk/react/menu", "web-haptics"]
}

const PROPS = [
  {
    name: "presentation",
    type: "\"popover\" | \"sheet\" | \"auto\"",
    default: "\"auto\"",
    description: "On DropdownMenu: a bottom sheet on touch screens."
  },
  {
    name: "tone",
    type: "\"theme\" | \"dark\"",
    default: "\"theme\"",
    description: "On DropdownMenuContent: keeps the menu dark in both themes."
  },
  {
    name: "onAction",
    type: "(value, details) => unknown",
    description: "On DropdownMenu: runs with the chosen value."
  },
  {
    name: "icon",
    type: "ReactNode",
    description: "On items: an icon before the label."
  },
  {
    name: "shortcut",
    type: "string",
    description: "On items: a shortcut hint. Your app binds the keys."
  },
  {
    name: "destructive",
    type: "boolean",
    default: "false",
    description: "On items: red styling for destructive actions."
  },
  {
    name: "closeOnSelect",
    type: "boolean",
    description: "Checkbox and radio items stay open by default."
  },
  {
    name: "side / align / sideOffset",
    type: "Side / Align / number",
    default: "\"bottom\" / \"center\" / 4",
    description: "On DropdownMenuContent."
  }
] as const

/**
 * Renders the Dropdown menu page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function DropdownMenuPage() {
  return (
    <>
      <Section title="Actions">
        <Preview code={actionsSource}>
          <Actions />
        </Preview>
      </Section>

      <Section title="Account menu">
        <Preview code={accountMenuSource}>
          <AccountMenu />
        </Preview>
      </Section>

      <Section title="Checkboxes and radios">
        <Preview height="lg" code={checkboxesAndRadiosSource}>
          <CheckboxesAndRadios />
        </Preview>
      </Section>

      <Section title="Alignment">
        <Preview code={alignmentSource}>
          <Alignment />
        </Preview>
      </Section>

      <Section title="Submenus">
        <Preview code={submenusSource}>
          <Submenus />
        </Preview>
      </Section>

      <Section title="Long menus">
        <Preview code={longMenuSource}>
          <LongMenu />
        </Preview>
      </Section>

      <Section title="Dark tone">
        <Preview code={darkToneSource}>
          <DarkTone />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
