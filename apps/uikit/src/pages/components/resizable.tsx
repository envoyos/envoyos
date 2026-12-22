/**
 * The Resizable page of the UI kit catalog. Panels the reader can drag to resize.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Build, { source as buildSource } from "../../examples/resizable/Build.tsx?example"
import Workspace, { source as workspaceSource } from "../../examples/resizable/Workspace.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Resizable",
  group: "Layout",
  order: 4,
  lead: "Panels the reader can drag to resize.",
  uses: ["@ui-sdk/react/resizable"]
}

const PROPS = [
  {
    name: "orientation",
    type: "\"horizontal\" | \"vertical\"",
    default: "\"horizontal\"",
    description: "Resizable: side by side or stacked."
  },
  {
    name: "autoSaveId",
    type: "string",
    description: "Resizable: remember the layout between visits."
  },
  {
    name: "defaultSize / minSize / maxSize",
    type: "number | string",
    description: "ResizablePanel: percent or a unit."
  },
  {
    name: "collapsible / collapsedSize",
    type: "boolean / number",
    description: "ResizablePanel: collapse past half the minimum."
  }
] as const

/**
 * Renders the Resizable page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function ResizablePage() {
  return (
    <>
      <Section title="Horizontal">
        <Preview height="lg" code={workspaceSource}>
          <Workspace />
        </Preview>
      </Section>

      <Section title="Vertical">
        <Preview height="lg" code={buildSource}>
          <Build />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
