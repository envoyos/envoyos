import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { storageAtom } from "../../features/data/atoms/storage.ts"
import { DataPending } from "../../features/data/components/DataPending.tsx"
import { StorageScreen } from "../../features/data/screens/StorageScreen.tsx"
import { preload } from "../../lib/preload.ts"
import { parseRoute } from "../../lib/routeView.ts"

/**
 * The Storage page reads its own data and owns its loading and failure states.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/storage")({
  staticData: { page: "storage", detailPage: true, ownsData: true },
  loader: ({ context, location }) =>
    preload(context.registry, storageAtom(parseRoute(location.href, "storage").view.before)),
  pendingComponent: DataPending,
  errorComponent: RouteFailure,
  component: StorageScreen
})
