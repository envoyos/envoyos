import { Link, Outlet, useRouterState } from "@tanstack/react-router"
import { lazy, Suspense, useEffect } from "react"

import { HapticsProvider } from "@envoyos/ui/haptics"
import { ArrowUpRightIcon, ChevronRight, MenuIcon } from "@envoyos/ui/icons"
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@envoyos/ui/sidebar"
import { Toaster } from "@envoyos/ui/toast"
import { MotionConfig } from "motion/react"

import { findPage } from "../registry.ts"
import { KitSidebar } from "./sidebar.tsx"

const Preview = lazy(() => import("../preview/Preview.tsx"))

export function Shell() {
  const location = useRouterState({ select: (state) => state.location })
  const [, section, slug] = location.pathname.split("/")
  const page = findPage(section ?? "", slug ?? "")
  const preview = new URLSearchParams(location.searchStr).get("preview")

  useEffect(() => {
    document.title = page?.meta.title ?? "UI kit"
  }, [page])

  if (preview !== null && page) {
    return (
      <Suspense fallback={<p role="status">Loading preview…</p>}>
        <Preview page={page} />
      </Suspense>
    )
  }

  return (
    <MotionConfig reducedMotion="user">
      <HapticsProvider>
        <SidebarProvider contained className="h-dvh" storageKey="workspace-uikit-sidebar">
          <KitSidebar />
          <SidebarInset className="min-h-0 overflow-y-auto overscroll-contain md:my-2 md:me-2 md:rounded-xl md:shadow-card">
            <header className="sticky top-0 z-30 flex h-11 shrink-0 items-center gap-2 border-b border-divider bg-bg/95 px-3 text-[13px] font-medium backdrop-blur-xl sm:px-5">
              <SidebarTrigger size="icon-sm" className="md:hidden" aria-label="Open navigation">
                <MenuIcon aria-hidden="true" />
              </SidebarTrigger>
              <Link to="/" className="hidden shrink-0 rounded-sm text-fg-muted hover:text-ink focus-ring sm:block">
                UI kit
              </Link>
              <ChevronRight size={13} className="hidden text-icon-muted sm:block" />
              {page && page.meta.group !== page.meta.title && (
                <>
                  <span className="hidden text-fg-muted md:block">{page.meta.group}</span>
                  <ChevronRight size={13} className="hidden text-icon-muted md:block" />
                </>
              )}
              <span className="truncate text-ink">{page?.meta.title ?? "Overview"}</span>
              {page && (
                <a
                  className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-sm px-2 py-1 text-xs text-fg-muted hover:bg-hover focus-ring"
                  href={import.meta.env.MODE === "artifact"
                    ? "#" + location.pathname + "?preview"
                    : location.pathname + "?preview"}
                >
                  Preview <ArrowUpRightIcon size={14} />
                </a>
              )}
            </header>
            <Outlet />
          </SidebarInset>
          <Toaster />
        </SidebarProvider>
      </HapticsProvider>
    </MotionConfig>
  )
}
