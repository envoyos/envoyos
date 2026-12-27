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
    /** The route shows one record, named by the URL's record ID. */
    detailPage?: boolean
    /** A detail route's header shows its title after the page name, and a pin of it keeps the record ID. */
    recordHeading?: boolean
    /** A detail route's document title, in place of the page name. */
    title?: string
  }

  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
