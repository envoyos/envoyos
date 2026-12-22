import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import ProjectWindow, { source as projectWindowSource } from "../../examples/menubar/ProjectWindow.tsx?example"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Menubar",
  group: "Menus",
  order: 4,
  lead: "A row of menus, navigated with arrow keys.",
  uses: ["@ui-sdk/react/menubar", "@ui-sdk/react/menu"]
}

const PROPS = [
  {
    name: "orientation",
    type: "\"horizontal\" | \"vertical\"",
    default: "\"horizontal\"",
    description: "Which arrow keys move between menus."
  },
  {
    name: "loop",
    type: "boolean",
    default: "true",
    description: "Wrap from the last menu to the first."
  },
  { name: "disabled", type: "boolean", default: "false", description: "Disable every trigger." }
] as const

export default function MenubarPage() {
  return (
    <>
      <Section title="Basic">
        <Preview code={projectWindowSource} height="xl" className="items-start">
          <ProjectWindow />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
