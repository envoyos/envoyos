/**
 * One worker machine: what it can take and the jobs it ran.
 * @stability unstable
 * @since 0.0.1
 */
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { useParams } from "@tanstack/react-router"

import { QueryState } from "../../../components/QueryState.tsx"
import { machineAtom } from "../atoms/machines.ts"
import { MachineActivity } from "../components/MachineActivity.tsx"

/**
 * The open machine's facts and latest jobs. Its heading holds the button that stops new jobs.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MachineScreen() {
  const { machineId } = useParams({ from: "/_app/machines/$machineId" })

  return (
    <QueryState
      atom={machineAtom(machineId)}
      name="this machine"
      pending={<SkeletonBox width="100%" height={180} />}
    >
      {(machine) => <MachineActivity machine={machine} />}
    </QueryState>
  )
}
