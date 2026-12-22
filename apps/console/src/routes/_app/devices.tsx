/**
 * The Devices page: paired devices grouped by kind, with their access state.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { devicesAtom } from "../../features/access/atoms/access.ts"
import { AccessSkeleton } from "../../features/access/components/AccessSkeleton.tsx"
import { DevicesScreen } from "../../features/access/screens/DevicesScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Paired devices, with the open device beside the list. `?before=` holds the server cursor of the page.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/devices")({
  staticData: { page: "devices", detailPage: true },
  loaderDeps: ({ search }) => ({ before: String(Reflect.get(search, "before") ?? "") }),
  loader: ({ context, deps }) => preload(context.registry, devicesAtom(deps.before)),
  pendingComponent: AccessSkeleton,
  errorComponent: RouteFailure,
  component: DevicesScreen
})
