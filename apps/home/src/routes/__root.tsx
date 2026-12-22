/**
 * The root route renders the matched page and nothing else.
 * @stability unstable
 * @since 0.0.1
 */
import { createRootRoute, Outlet } from "@tanstack/react-router"

/**
 * The root of the route tree.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createRootRoute({ component: Outlet })
