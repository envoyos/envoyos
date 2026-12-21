import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { hostStatusAtom } from "../../features/platform/atoms/host.ts"
import { infrastructureAtom } from "../../features/settings/atoms/services.ts"
import { ServicesSkeleton } from "../../features/settings/components/SettingsSkeleton.tsx"
import { ServicesScreen } from "../../features/settings/screens/ServicesScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/services")({
  staticData: { page: "services", detailPage: true, ownsData: true },
  loader: ({ context }) => preload(context.registry, infrastructureAtom, hostStatusAtom),
  pendingComponent: ServicesSkeleton,
  errorComponent: RouteFailure,
  component: ServicesScreen
})
