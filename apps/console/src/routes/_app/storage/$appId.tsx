import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../../components/RouteFailure.tsx"
import { storageAtom } from "../../../features/data/atoms/storage.ts"
import { uploadsAtom } from "../../../features/data/atoms/uploads.ts"
import { StorageAppScreen } from "../../../features/data/screens/StorageAppScreen.tsx"
import { preload } from "../../../lib/preload.ts"
import { parseRoute } from "../../../lib/routeView.ts"

/**
 * One application's storage. The parent route renders the pending state, so this one adds none.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/storage/$appId")({
  staticData: { page: "storage", detailPage: true, ownsData: true },
  loader: ({ context, location }) =>
    preload(context.registry, storageAtom(parseRoute(location.href, "storage").view.before), uploadsAtom("")),
  errorComponent: RouteFailure,
  component: StorageAppScreen
})
