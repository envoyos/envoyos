import { Link, Outlet } from "@tanstack/react-router"

import { HapticsProvider } from "@envoyos/tide-ui/haptics"
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@envoyos/tide-ui/sidebar"
import { Toaster } from "@envoyos/tide-ui/toast"
import { MenuIcon } from "lucide-react"

import { Logo } from "./logo.tsx"
import { KitSidebar } from "./sidebar.tsx"

export function Shell() {
  return (
    <HapticsProvider>
      <SidebarProvider storageKey="tide-uikit-sidebar">
        <KitSidebar />
        <SidebarInset>
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-bg/85 ps-4 pe-2 shadow-[inset_0_-1px_0_var(--color-hairline)] backdrop-blur-xl md:hidden">
            <Link to="/" className="rounded-md focus-ring" aria-label="tide UI home">
              <Logo />
            </Link>
            <SidebarTrigger size="icon" aria-label="Open navigation">
              <MenuIcon aria-hidden="true" />
            </SidebarTrigger>
          </header>
          <Outlet />
        </SidebarInset>
        <Toaster />
      </SidebarProvider>
    </HapticsProvider>
  )
}
