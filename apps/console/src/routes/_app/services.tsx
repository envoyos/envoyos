/**
 * The Services page: what the owner set up, how the server is doing and the checks behind them.
 * @stability unstable
 * @since 0.0.1
 */
import { setupAtom } from "@envoyos/react-host/setup/SetupAtoms"
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { hostStatusAtom } from "../../features/platform/atoms/host.ts"
import { serviceChecksAtom } from "../../features/settings/atoms/services.ts"
import { ServicesSkeleton } from "../../features/settings/components/SettingsSkeleton.tsx"
import { ServicesScreen } from "../../features/settings/screens/ServicesScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Loads the setup, the service checks and the host status.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/services")({
  staticData: { page: "services", detailPage: true },
  loader: ({ context }) => preload(context.registry, setupAtom, serviceChecksAtom, hostStatusAtom),
  pendingComponent: ServicesSkeleton,
  errorComponent: RouteFailure,
  component: ServicesScreen
})
