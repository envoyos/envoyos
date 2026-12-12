import { Link, Outlet, useRouterState } from "@tanstack/react-router"
import { lazy, Suspense } from "react"

import { HapticsProvider } from "@envoyos/ui/haptics"
import { MenuIcon } from "@envoyos/ui/icons"
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@envoyos/ui/sidebar"
import { Toaster } from "@envoyos/ui/toast"
import { MotionConfig } from "motion/react"

import { Logo } from "./logo.tsx"
import { KitSidebar } from "./sidebar.tsx"

const Preview = lazy(() => import("../preview/Preview.tsx"))

export function Shell() {
  const location = useRouterState({ select: (state) => state.location })
  const preview = new URLSearchParams(location.searchStr).get("preview")

  if (preview !== null) {
    return (
      <Suspense fallback={<p role="status">Loading preview…</p>}>
        <Preview state={preview || location.pathname.slice(1) || "home"} />
      </Suspense>
    )
  }

  return (
    <MotionConfig reducedMotion="user">
      <HapticsProvider>
        <SidebarProvider storageKey="envoyos-uikit-sidebar">
          <KitSidebar />
          <SidebarInset className="md:my-2 md:me-2 md:rounded-xl md:shadow-card">
            <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-bg/85 ps-4 pe-2 shadow-[inset_0_-1px_0_var(--color-hairline)] backdrop-blur-xl md:hidden">
              <Link to="/" className="rounded-md focus-ring" aria-label="EnvoyOS UI home">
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
    </MotionConfig>
  )
}
