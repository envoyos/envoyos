/**
 * Sidebar example: skeleton rows hold the menu's place while its items load.
 * @stability unstable
 * @since 0.0.1
 */
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuSkeleton,
  SidebarProvider,
  SidebarSearch,
  SidebarTrigger
} from "@envoyos/ui/sidebar"

// Uneven widths read as text still arriving, not as a broken list.
const ROW_WIDTHS = ["70%", "52%", "84%", "60%"]

/**
 * Skeleton rows hold the menu's place while its items load.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Loading() {
  return (
    <div className="h-[560px] w-full overflow-hidden rounded-xl bg-bg shadow-hairline">
      {/* Only one sidebar on a page should own the toggle shortcut. */}
      <SidebarProvider contained shortcut={false}>
        <Sidebar>
          <SidebarHeader>
            <SidebarSearch disabled />
          </SidebarHeader>
          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupLabel>
                <span>Workspace</span>
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu aria-busy="true">
                  {ROW_WIDTHS.map((width) => (
                    <li key={width}>
                      <SidebarMenuSkeleton width={width} />
                    </li>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>
        </Sidebar>
        <SidebarInset>
          <header className="flex h-14 shrink-0 items-center gap-2 px-3 shadow-[inset_0_-1px_0_var(--color-hairline)]">
            <SidebarTrigger />
          </header>
        </SidebarInset>
      </SidebarProvider>
    </div>
  )
}
