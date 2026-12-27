/**
 * Paired worker machines.
 * @stability unstable
 * @since 0.0.1
 */
import { useParams } from "@tanstack/react-router"

import { Breakdown } from "../../../components/Breakdown.tsx"
import { NotFound } from "../../../components/NotFound.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { machinesAtom } from "../atoms/machines.ts"
import { MachineDrain } from "../components/MachineDrain.tsx"
import { MachinesSkeleton } from "../components/MachinesSkeleton.tsx"
import { useMachineRows } from "../hooks/useMachineRows.ts"
import { machineList, machineRecord } from "../model/listings.tsx"
import type { Machine } from "../model/machine.ts"

/**
 * Lists paired machines. A link to a machine that is not paired, or was removed, shows a not-found state instead of
 * the list, because the detail route renders only for a known machine.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MachinesScreen() {
  return (
    <QueryState atom={machinesAtom} name="machines" pending={<MachinesSkeleton />}>
      {(machines) => <Machines machines={machines} />}
    </QueryState>
  )
}

function Machines({ machines }: { machines: ReadonlyArray<Machine> }) {
  const { href } = useScreen()
  const { machineId } = useParams({ strict: false })
  const rows = useMachineRows(machines)

  const selected = machineId === undefined ? undefined : rows.find(({ id }) => id === machineId)

  if (machineId !== undefined && !selected) {
    return (
      <NotFound
        title="We couldn’t find this machine"
        description="It may have been revoked, or the link is incomplete."
        back={{ href: href("machines"), label: "Back to machines" }}
      />
    )
  }

  const online = rows.filter((row) => row.online)
  const draining = online.filter((row) => row.draining).length

  return (
    <ResourceList
      listing={machineList}
      record={machineRecord}
      rows={rows}
      selected={selected}
      controls={selected && <MachineDrain machine={selected} />}
    >
      <Breakdown
        label="Worker availability"
        groups={[
          ["Online", online.length - draining],
          ["Finishing up", draining],
          ["Offline", rows.length - online.length]
        ]}
      />
    </ResourceList>
  )
}
