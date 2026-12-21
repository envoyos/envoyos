/**
 * Worker limits and execution history.
 * @stability unstable
 * @since 0.0.1
 */
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { useParams } from "@tanstack/react-router"

import { QueryState } from "../../../components/QueryState.tsx"
import { machineAtom } from "../atoms/machines.ts"
import { MachineActivity } from "../components/MachineActivity.tsx"
import { MachineDrain } from "../components/MachineDrain.tsx"

/**
 * Compare the approved ceiling with the worker's reported capacity, and drain or resume the machine.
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
      {(machine) => (
        <div className="grid min-w-0 gap-3">
          <div className="flex justify-end empty:hidden">
            <MachineDrain machine={machine} />
          </div>
          <MachineActivity machine={machine} />
        </div>
      )}
    </QueryState>
  )
}
