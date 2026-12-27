/**
 * What the agents did, newest first, and the page of one run.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { useParams } from "@tanstack/react-router"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { humanize } from "../../../lib/humanize.ts"
import { agentRunsAtom, agentsAtom } from "../atoms/agents.ts"
import { IntelligenceSkeleton } from "../components/IntelligenceSkeleton.tsx"
import { isActive, RunActions, StopRun } from "../components/StopRun.tsx"
import { agentRunList, agentRunRecord, type AgentRunRow } from "../model/agentListings.tsx"

/**
 * List agent runs. A run of an agent that was removed is called "Removed agent".
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AgentRunsScreen() {
  const { runId } = useParams({ strict: false })
  const agents = useAtomValue(agentsAtom)

  const loaded = Option.getOrUndefined(AsyncResult.value(agents))
  const names = new Map(loaded?.map((agent) => [agent.id, humanize(agent.name)]))

  return (
    <QueryState atom={agentRunsAtom} name="agent runs" pending={<IntelligenceSkeleton />}>
      {(runs) => {
        const rows = runs.map((run): AgentRunRow => ({
          ...run,
          name: names.get(run.agent) ?? (loaded ? "Removed agent" : "Agent"),
          ...!isActive(run) && { durationMs: run.updated - run.created }
        }))
        const selected = rows.find(({ id }) => id === runId)

        return (
          <ResourceList
            listing={{ ...agentRunList, actions: (row) => <RunActions run={row} label={row.name} /> }}
            record={agentRunRecord}
            controls={selected && <StopRun run={selected} />}
            rows={rows}
            selected={selected}
          />
        )
      }}
    </QueryState>
  )
}
