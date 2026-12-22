/**
 * Home's file-based routes: the desktop at `/` and the account screens at `/auth`.
 * @stability unstable
 * @since 0.0.1
 */
import { createRouter } from "@tanstack/react-router"

import { routeTree } from "./routeTree.gen.ts"

/**
 * The router for every Home route, with scroll restoration.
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
