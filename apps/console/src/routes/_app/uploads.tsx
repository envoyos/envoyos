/**
 * The Uploads page: in-flight reservations and recent processing attempts, without file contents.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { uploadsAtom } from "../../features/data/atoms/uploads.ts"
import { DataPending } from "../../features/data/components/DataPending.tsx"
import { UploadsScreen } from "../../features/data/screens/UploadsScreen.tsx"
import { preload } from "../../lib/preload.ts"
import { parseRoute } from "../../lib/routeView.ts"

/**
 * Shows one page of uploads. `?before=` holds the server cursor of the page.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/uploads")({
  staticData: { page: "uploads", detailPage: true },
  loader: ({ context, location }) =>
    preload(context.registry, uploadsAtom(parseRoute(location.href, "uploads").view.before)),
  pendingComponent: DataPending,
  errorComponent: RouteFailure,
  component: UploadsScreen
})
