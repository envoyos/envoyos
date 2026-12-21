/**
 * Browser router for the static Console host.
 * @stability unstable
 * @since 0.0.1
 */
import { createRouter } from "@tanstack/react-router"
import type { Page } from "./features/shell/model/pages.ts"
import type { ConsoleContext } from "./routes/__root.tsx"
import { routeTree } from "./routeTree.gen.ts"

/**
 * Share grant state with loaders and route components.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export function getRouter(context: ConsoleContext) {
  return createRouter({ routeTree, context, defaultPreload: "intent", scrollRestoration: true })
}

declare module "@tanstack/react-router" {
  interface StaticDataRouteOption {
    page?: Page
    detailPage?: boolean
    /** The route preloads its own atoms and renders its own states, so the shell reads no page data. Until 12.15. */
    ownsData?: boolean
  }

  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
