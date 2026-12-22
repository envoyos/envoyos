/**
 * Paired worker machines.
 * @stability unstable
 * @since 0.0.1
 */
import { IllustrationServers } from "@envoyos/ui/illustrations/infrastructure"
import { useParams } from "@tanstack/react-router"

import { Breakdown } from "../../../components/Breakdown.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { machinesAtom } from "../atoms/machines.ts"
import { MachinesSkeleton } from "../components/MachinesSkeleton.tsx"
import { useMachineRows } from "../hooks/useMachineRows.ts"
import { machineList, machineRecord } from "../model/listings.ts"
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
  const { operator, href } = useScreen()
  const { machineId } = useParams({ strict: false })
  const rows = useMachineRows(machines, operator.preview)
  const selected = machineId === undefined ? undefined : rows.find(({ id }) => id === machineId)

  if (machineId !== undefined && !selected) {
    return (
      <section className="grid min-h-[min(45dvh,24rem)] content-center justify-items-center gap-3 p-5 text-center text-fg-muted [&_h2]:font-medium [&_h2]:text-fg">
        <IllustrationServers />
        <h2>Machine not found</h2>
        <p className="max-w-sm text-xs leading-relaxed">
          It may have been revoked, or the link is incomplete. Check the list of paired machines.
        </p>
        <a href={href("machines")} className="text-xs text-accent hover:underline">Back to machines</a>
      </section>
    )
  }

  const online = rows.filter((row) => row.online)
  const draining = online.filter((row) => row.draining).length

  return (
    <ResourceList listing={machineList} record={machineRecord} rows={rows} selected={selected}>
      <Breakdown
        label="Worker availability"
        groups={[
          ["Online", online.length - draining],
          ["Draining", draining],
          ["Offline", rows.length - online.length]
        ]}
      />
    </ResourceList>
  )
}
