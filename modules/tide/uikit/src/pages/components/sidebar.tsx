import type { ReactNode } from "react"

import { SidebarProvider } from "@envoyos/tide-ui/sidebar"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { DemoSidebar } from "../../docs/sidebar-demo.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Sidebar",
  group: "Navigation",
  order: 1,
  lead: "App navigation that collapses to an icon rail.",
  uses: ["@ui-sdk/react/collapsible", "@ui-sdk/react/drawer", "@tanstack/react-hotkeys", "motion"]
}

function Frame({ children }: { readonly children: ReactNode }) {
  return <div className="h-[560px] w-full overflow-hidden rounded-xl bg-bg shadow-hairline">{children}</div>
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
  { name: "SidebarProvider shortcut", type: "boolean", default: "true", description: "⌘B / Ctrl+B toggles." },
  {
    name: "SidebarProvider width / railWidth",
    type: "string",
    default: "\"272px\" / \"64px\"",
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

export default function SidebarPage() {
  return (
    <>
      <Section title="Sidebar">
        <Preview
          stage="plain"
          className="p-0! sm:p-0!"
          code={`<SidebarProvider>
  <Sidebar>
    <SidebarHeader>…<SidebarSearch /></SidebarHeader>
    <SidebarContent>
      <SidebarGroup>
        <SidebarGroupLabel><span>Workspace</span></SidebarGroupLabel>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton isActive tooltip="Dashboard" render={<Link to="/today" />}>
              <LayoutDashboardIcon /><span>Dashboard</span>
            </SidebarMenuButton>
            <SidebarMenuBadge variant="accent">12</SidebarMenuBadge>
          </SidebarMenuItem>
          <SidebarMenuItem collapsible>
            <SidebarMenuButton tooltip="Projects"><FolderIcon /><span>Projects</span></SidebarMenuButton>
            <SidebarMenuSub>…</SidebarMenuSub>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarGroup>
    </SidebarContent>
    <SidebarFooter>…</SidebarFooter>
  </Sidebar>
  <SidebarInset><SidebarTrigger />…</SidebarInset>
</SidebarProvider>`}
        >
          <Frame>
            <SidebarProvider contained storageKey={null} shortcut={false}>
              <DemoSidebar />
            </SidebarProvider>
          </Frame>
        </Preview>
      </Section>

      <Section title="Icon rail">
        <Preview stage="plain" className="p-0! sm:p-0!">
          <Frame>
            <SidebarProvider contained defaultOpen={false} storageKey={null} shortcut={false}>
              <DemoSidebar />
            </SidebarProvider>
          </Frame>
        </Preview>
      </Section>

      <Section title="Loading">
        <Preview stage="plain" className="p-0! sm:p-0!">
          <Frame>
            <SidebarProvider contained storageKey={null} shortcut={false}>
              <DemoSidebar loading />
            </SidebarProvider>
          </Frame>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
