/**
 * One paired device: its granted access and recent activity.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../../components/RouteFailure.tsx"
import { devicesAtom } from "../../../features/access/atoms/access.ts"
import { DeviceScreen } from "../../../features/access/screens/DeviceScreen.tsx"
import { preload } from "../../../lib/preload.ts"

/**
 * One paired device, read from the list page it is on. The parent route renders the pending state.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/devices/$deviceId")({
  staticData: { page: "devices", detailPage: true },
  loaderDeps: ({ search }) => ({ before: String(Reflect.get(search, "before") ?? "") }),
  loader: ({ context, deps }) => preload(context.registry, devicesAtom(deps.before)),
  errorComponent: RouteFailure,
  component: DeviceScreen
})
