/**
 * The catalog's routes: home, one route per page by section and slug, and the not-found page.
 * @stability unstable
 * @since 0.0.1
 */
import { createRootRoute, createRoute, createRouter, notFound } from "@tanstack/react-router"

import { PageFrame } from "./docs/page-frame.tsx"
import { findPage } from "./registry.ts"
import { Home } from "./shell/home.tsx"
import { PageError, PageNotFound } from "./shell/page-error.tsx"
import { Shell } from "./shell/shell.tsx"

const rootRoute = createRootRoute({ component: Shell, notFoundComponent: PageNotFound })

const homeRoute = createRoute({ getParentRoute: () => rootRoute, path: "/", component: Home })

const pageRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "$section/$slug",
  loader: ({ params }) => {
    const page = findPage(params.section, params.slug)
    if (!page) {
      throw notFound()
    }

    return { page }
  },
  // One page that throws while rendering shows an error in place of that page; the sidebar keeps working.
  errorComponent: PageError,
  component: function PageRoute() {
    const { page } = pageRoute.useLoaderData()

    return <PageFrame page={page} />
  }
})

/**
 * The catalog router. It preloads routes on intent and scrolls the sidebar inset back to the top on navigation.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const router = createRouter({
  routeTree: rootRoute.addChildren([homeRoute, pageRoute]),
  defaultPreload: "intent",
  scrollRestoration: true,
  scrollToTopSelectors: ["[data-slot=\"sidebar-inset\"]"]
})

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router
  }
}
