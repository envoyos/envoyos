import { createRouter } from "@tanstack/react-router"
import { routeTree } from "./routeTree.gen.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const router = createRouter({ routeTree, scrollRestoration: true })

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router
  }
}
