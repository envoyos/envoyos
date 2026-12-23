/**
 * The catalog's app shell: sidebar, page outlet, toaster and the isolated example preview.
 * @stability unstable
 * @since 0.0.1
 */
import { HapticsProvider } from "@envoyos/ui/haptics"
import { ArrowUpRightIcon, ChevronRight, MenuIcon } from "@envoyos/ui/icons"
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@envoyos/ui/sidebar"
import { Link, Outlet, useMatch, useRouterState } from "@tanstack/react-router"
import { MotionConfig } from "motion/react"
import { lazy, Suspense, useEffect } from "react"

import { KitSidebar } from "./sidebar.tsx"

const Preview = lazy(() => import("../preview/Preview.tsx"))
// No toast shows before a page has loaded, so the toaster stays out of the landing chunk.
const Toaster = lazy(() => import("@envoyos/ui/toast").then((module) => ({ default: module.Toaster })))

/**
 * Lays out the sidebar and the current page, and sets the document title. A `preview` search parameter renders
 * the page's examples alone instead.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Shell() {
  const location = useRouterState({ select: (state) => state.location })
  // The page route's loader resolved the page; the shell reads it instead of parsing the path again.
  const page = useMatch({ from: "/$section/$slug", shouldThrow: false })?.loaderData?.page
  const preview = new URLSearchParams(location.searchStr).get("preview")
  const missing = useRouterState({ select: (state) => state.matches.some((match) => match.status === "notFound") })
  const title = page?.meta.title ?? (missing ? "Not found" : undefined)

  useEffect(() => {
    document.title = title ? title + ", UI kit" : "UI kit"
  }, [title])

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
              <span className="truncate text-ink">{title ?? "Overview"}</span>
              {page && (
                <a
                  className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-sm px-2 py-1 text-xs text-fg-muted hover:bg-hover focus-ring"
                  href={location.pathname + "?preview"}
                >
                  Preview <ArrowUpRightIcon size={14} />
                </a>
              )}
            </header>
            <Outlet />
          </SidebarInset>
          <Suspense>
            <Toaster />
          </Suspense>
        </SidebarProvider>
      </HapticsProvider>
    </MotionConfig>
  )
}
