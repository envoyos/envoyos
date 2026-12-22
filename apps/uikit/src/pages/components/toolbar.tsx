/**
 * The Toolbar page of the UI kit catalog. A strip of related controls with one tab stop.
 * @stability unstable
 * @since 0.0.1
 */
import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import ProjectsToolbar, { source as projectsToolbarSource } from "../../examples/toolbar/ProjectsToolbar.tsx?example"
import Vertical, { source as verticalSource } from "../../examples/toolbar/Vertical.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Toolbar",
  group: "Navigation",
  order: 6,
  lead: "A strip of related controls with one tab stop.",
  uses: ["@ui-sdk/react/toolbar", "@ui-sdk/react/toggle"]
}

const PROPS = [
  {
    name: "orientation",
    type: "\"horizontal\" | \"vertical\"",
    default: "\"horizontal\"",
    description: "Which arrow keys move between items."
  },
  { name: "loop", type: "boolean", description: "Whether arrow keys wrap around." },
  { name: "disabled", type: "boolean", description: "On the toolbar, a group or an item." },
  {
    name: "ToolbarToggle",
    type: "component",
    description: "Holds the pressed layer while on; joins arrow-key navigation."
  }
] as const

/**
 * Renders the Toolbar page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function ToolbarPage() {
  return (
    <>
      <Section title="Basic">
        <Preview height="lg" code={projectsToolbarSource}>
          <ProjectsToolbar />
        </Preview>
      </Section>

      <Section title="Vertical">
        <Preview height="lg" code={verticalSource}>
          <Vertical />
        </Preview>
      </Section>

      <Section title="Guidance">
        <Note tone="do">
          Give icon-only items an aria-label, and the toolbar one that names what it acts on.
        </Note>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
