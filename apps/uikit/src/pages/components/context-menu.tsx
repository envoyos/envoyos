/**
 * The Context menu page of the UI kit catalog. A menu opened by right-click or long-press.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import ProjectCard, { source as projectCardSource } from "../../examples/context-menu/ProjectCard.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Context menu",
  group: "Menus",
  order: 3,
  lead: "A menu opened by right-click or long-press.",
  uses: ["@ui-sdk/react/menu"]
}

const PROPS = [
  {
    name: "disabled",
    type: "boolean",
    default: "false",
    description: "On ContextMenuTrigger: leave the browser's own menu in place."
  },
  {
    name: "payload",
    type: "unknown",
    description: "On ContextMenuTrigger: data for the menu, like the row it belongs to."
  },
  {
    name: "tone",
    type: "\"theme\" | \"dark\"",
    default: "\"theme\"",
    description: "On ContextMenuContent: \"dark\" keeps it dark in both themes."
  }
] as const

/**
 * Renders the Context menu page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function ContextMenuPage() {
  return (
    <>
      <Section title="Right-click a project">
        <Preview height="lg" code={projectCardSource}>
          <ProjectCard />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
