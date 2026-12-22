/**
 * The Navigation menu page of the UI kit catalog. Site navigation with panels that morph between triggers.
 * @stability unstable
 * @since 0.0.1
 */
import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import SiteNavigation, {
  source as siteNavigationSource
} from "../../examples/navigation-menu/SiteNavigation.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Navigation menu",
  group: "Navigation",
  order: 3,
  lead: "Site navigation with panels that morph between triggers.",
  uses: ["@ui-sdk/react/navigation-menu"]
}

const PROPS = [
  { name: "value / defaultValue", type: "string | null", description: "The open item." },
  {
    name: "sideOffset",
    type: "number",
    default: "8",
    description: "Gap between the list and the viewport."
  },
  {
    name: "title / description / icon",
    type: "ReactNode",
    description: "On NavigationMenuLink: the rich link layout."
  },
  { name: "current", type: "boolean", description: "On a link: marks the current page." },
  {
    name: "NavigationMenuTopLink",
    type: "component",
    description: "A plain link beside the triggers."
  }
] as const

/**
 * Renders the Navigation menu page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function NavigationMenuPage() {
  return (
    <>
      <Section title="Basic">
        <Preview height="xl" className="items-start" code={siteNavigationSource}>
          <SiteNavigation />
        </Preview>
      </Section>

      <Section title="Guidance">
        <Note>
          Use it for site navigation: groups of ordinary links. For actions, use a dropdown menu.
        </Note>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
