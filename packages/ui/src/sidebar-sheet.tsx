/**
 * The sidebar on phones: an off-canvas drawer that slides in from its side. `Sidebar` loads this module only below
 * `md`, so a desktop page never downloads the drawer.
 * @stability unstable
 * @since 0.0.1
 */
import { type ComponentProps, useCallback } from "react"

import { Drawer, DrawerContent, DrawerTitle } from "./drawer.tsx"
import { cn } from "./lib/cn.ts"
import { useSidebar } from "./lib/sidebar-state.ts"

/**
 * Props for `SidebarSheet`: the `nav` props `Sidebar` passes through, its side and its accessible name.
 * @internal
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export type SidebarSheetProps = ComponentProps<"nav"> & {
  readonly side: "left" | "right"
  readonly label: string
}

/**
 * The phone sheet that holds the sidebar's content. It opens and closes with `openMobile`.
 * @internal
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function SidebarSheet({ side, label, className, children, ...props }: SidebarSheetProps) {
  const { openMobile, setOpenMobile } = useSidebar()
  const change = useCallback((next: boolean) => setOpenMobile(next), [setOpenMobile])

  return (
    <Drawer side={side} open={openMobile} onOpenChange={change}>
      <DrawerContent
        grip={false}
        className="data-[side=left]:w-[min(300px,86vw)] data-[side=right]:w-[min(300px,86vw)]"
      >
        <DrawerTitle className="sr-only">{label}</DrawerTitle>
        <nav
          aria-label={label}
          {...props}
          data-slot="sidebar"
          data-state="expanded"
          data-mobile=""
          className={cn(
            "group/sidebar flex h-full min-h-0 flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-fg",
            className
          )}
        >
          {children}
        </nav>
      </DrawerContent>
    </Drawer>
  )
}
