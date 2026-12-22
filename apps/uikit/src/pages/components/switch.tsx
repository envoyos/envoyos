import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import SettingsList, { source as settingsListSource } from "../../examples/switch/SettingsList.tsx?example"
import Sizes, { source as sizesSource } from "../../examples/switch/Sizes.tsx?example"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Switch",
  group: "Forms",
  order: 11,
  lead: "Turns a setting on or off.",
  uses: ["@ui-sdk/react/switch", "web-haptics"]
}

const PROPS = [
  {
    name: "checked / defaultChecked",
    type: "boolean",
    description: "Controlled or starting state."
  },
  {
    name: "onCheckedChange",
    type: "(checked, details) => void",
    description: "Also plays a selection haptic."
  },
  {
    name: "size",
    type: "\"sm\" | \"md\" | \"lg\"",
    default: "\"md\"",
    description: "22×14, 30×20 or 44×26."
  },
  {
    name: "disabled / readOnly",
    type: "boolean",
    default: "false",
    description: "Native form behavior."
  }
] as const

export default function SwitchPage() {
  return (
    <>
      <Section title="Sizes">
        <Preview code={sizesSource}>
          <Sizes />
        </Preview>
      </Section>

      <Section title="In a list">
        <Preview height="lg" code={settingsListSource}>
          <SettingsList />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
