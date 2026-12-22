/**
 * One app's storage: its transfers and file activity.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../../components/RouteFailure.tsx"
import { storageAtom } from "../../../features/data/atoms/storage.ts"
import { uploadsAtom } from "../../../features/data/atoms/uploads.ts"
import { StorageAppScreen } from "../../../features/data/screens/StorageAppScreen.tsx"
import { preload } from "../../../lib/preload.ts"
import { parseRoute } from "../../../lib/routeView.ts"

/**
 * Loads the storage page and the recent uploads the app's activity reads. The parent route renders the pending state,
 * so this one adds none.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/storage/$appId")({
  staticData: { page: "storage", detailPage: true },
  loader: ({ context, location }) =>
    preload(context.registry, storageAtom(parseRoute(location.href, "storage").view.before), uploadsAtom("")),
  errorComponent: RouteFailure,
  component: StorageAppScreen
})
