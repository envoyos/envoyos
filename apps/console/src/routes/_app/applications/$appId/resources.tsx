/**
 * The former Resources tab. Storage moved to the app's settings and its jobs to the overview.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute, redirect } from "@tanstack/react-router"

/**
 * Links to `/resources` open the app's settings.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/applications/$appId/resources")({
  staticData: { page: "applications", detailPage: true },
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/applications/$appId/settings", params, search: true, replace: true })
  }
})
