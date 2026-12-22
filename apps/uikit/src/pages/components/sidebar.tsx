/**
 * The Sidebar page of the UI kit catalog. App navigation that collapses to an icon rail.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import AppSidebar, { source as appSidebarSource } from "../../examples/sidebar/AppSidebar.tsx?example"
import IconRail, { source as iconRailSource } from "../../examples/sidebar/IconRail.tsx?example"
import Loading, { source as loadingSource } from "../../examples/sidebar/Loading.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Sidebar",
  group: "Navigation",
  order: 1,
  lead: "App navigation that collapses to an icon rail.",
  uses: ["@ui-sdk/react/collapsible", "@ui-sdk/react/drawer", "@tanstack/react-hotkeys", "motion"]
}

const PROPS = [
  {
    name: "SidebarProvider defaultOpen / open",
    type: "boolean",
    default: "true",
    description: "Desktop expanded state. Controlled with onOpenChange."
  },
  {
    name: "SidebarProvider storageKey",
    type: "string | null",
    default: "null",
    description: "Optional local demo storage. Apps control open with their account preferences."
  },
  {
    name: "SidebarProvider shortcut",
    type: "boolean",
    default: "true",
    description: "Ctrl+B, or Command+B on a Mac, toggles it. Keep it on one sidebar per page."
  },
  {
    name: "SidebarProvider width / railWidth",
    type: "string",
    default: "\"244px\" / \"64px\"",
    description: "Expanded and rail widths."
  },
  {
    name: "SidebarProvider contained",
    type: "boolean",
    default: "false",
    description: "Lay out inside the parent instead of the viewport."
  },
  {
    name: "Sidebar collapsible",
    type: "\"icon\" | \"none\"",
    default: "\"icon\"",
    description: "Collapse to a rail of icons, or never."
  },
  { name: "Sidebar side", type: "\"left\" | \"right\"", default: "\"left\"", description: "Edge it sits on." },
  {
    name: "SidebarMenuButton isActive",
    type: "boolean",
    default: "false",
    description: "Marks the current item."
  },
  {
    name: "SidebarMenuButton tooltip",
    type: "ReactNode",
    description: "Shown beside the button in the rail."
  },
  {
    name: "SidebarMenuButton render",
    type: "ReactElement | (props) => ReactElement",
    description: "Render your router's link."
  },
  {
    name: "SidebarMenuItem / SidebarGroup collapsible",
    type: "boolean",
    default: "false",
    description: "Makes the item or group collapsible."
  },
  {
    name: "SidebarMenuAction showOnHover",
    type: "boolean",
    default: "false",
    description: "Hidden until hover or focus."
  },
  {
    name: "SidebarMenuBadge variant",
    type: "\"count\" | \"accent\"",
    default: "\"count\"",
    description: "Quiet number, or an accent pill for unread."
  },
  {
    name: "useSidebar()",
    type: "{ open, setOpen, openMobile, setOpenMobile, isMobile, collapsed, toggle }",
    description: "State for parts of your own."
  }
] as const

/**
 * Renders the Sidebar page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function SidebarPage() {
  return (
    <>
      <Section title="Sidebar" lead="This one owns the toggle shortcut. Hover the toggle to see it.">
        <Preview className="p-0! sm:p-0!" code={appSidebarSource}>
          <AppSidebar />
        </Preview>
      </Section>

      <Section title="Icon rail">
        <Preview className="p-0! sm:p-0!" code={iconRailSource}>
          <IconRail />
        </Preview>
      </Section>

      <Section title="Loading">
        <Preview className="p-0! sm:p-0!" code={loadingSource}>
          <Loading />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
