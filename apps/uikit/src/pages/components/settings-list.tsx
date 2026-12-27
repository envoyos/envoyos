/**
 * The Settings list page of the UI kit catalog. Rows of settings in one card.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Basic, { source as basicSource } from "../../examples/settings-list/Basic.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Settings list",
  group: "Forms",
  order: 30,
  lead: "Settings as rows: the label on the left, the control on the right.",
  uses: ["@ui-sdk/react/popover"]
}

const PROPS = [
  { name: "title / actions", type: "ReactNode", description: "SettingsList: the heading and what sits beside it." },
  { name: "icon", type: "ReactNode", description: "SettingsRow: a 16px icon or a mark." },
  { name: "hint", type: "ReactNode", description: "SettingsRow: one short line under the title." },
  {
    name: "stacked",
    type: "boolean",
    default: "false",
    description: "SettingsRow: puts a wide control on its own line."
  },
  { name: "InfoTip label", type: "string", description: "Names the info button, such as “About backups”." }
] as const

/**
 * Renders the Settings list page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function SettingsListPage() {
  return (
    <>
      <Section title="Rows">
        <Preview height="lg" code={basicSource}>
          <Basic />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
