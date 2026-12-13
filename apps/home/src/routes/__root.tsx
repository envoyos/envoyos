import { createRootRoute, Outlet } from "@tanstack/react-router"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createRootRoute({ component: Outlet })
