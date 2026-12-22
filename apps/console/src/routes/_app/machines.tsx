/**
 * The Machines page: paired worker machines.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { machinesAtom } from "../../features/platform/atoms/machines.ts"
import { MachinesSkeleton } from "../../features/platform/components/MachinesSkeleton.tsx"
import { MachinesScreen } from "../../features/platform/screens/MachinesScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Loads the machines and shows the open machine beside the list.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/machines")({
  staticData: { page: "machines", detailPage: true },
  loader: ({ context }) => preload(context.registry, machinesAtom),
  pendingComponent: MachinesSkeleton,
  errorComponent: RouteFailure,
  component: MachinesScreen
})
