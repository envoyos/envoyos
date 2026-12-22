/**
 * One worker machine: its limits and execution history.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../../components/RouteFailure.tsx"
import { machineAtom, machinesAtom } from "../../../features/platform/atoms/machines.ts"
import { MachineScreen } from "../../../features/platform/screens/MachineScreen.tsx"
import { preload } from "../../../lib/preload.ts"

/**
 * Loads the list and the open machine. The parent route renders the pending state, so this one adds none.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/machines/$machineId")({
  staticData: { page: "machines", detailPage: true },
  loader: ({ context, params }) => preload(context.registry, machinesAtom, machineAtom(params.machineId)),
  errorComponent: RouteFailure,
  component: MachineScreen
})
