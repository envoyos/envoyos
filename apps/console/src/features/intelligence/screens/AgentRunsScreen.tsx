/**
 * Agent runs, newest first, with the open run beside the list.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { useParams } from "@tanstack/react-router"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { agentRunsAtom, agentsAtom } from "../atoms/agents.ts"
import { IntelligenceSkeleton } from "../components/IntelligenceSkeleton.tsx"
import { RunActions } from "../components/StopRun.tsx"
import { agentRunList, agentRunRecord } from "../model/listings.ts"

/**
 * List agent runs. Each row names its agent once the agent list loads and shows the agent ID until then.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AgentRunsScreen() {
  const { runId } = useParams({ strict: false })
  const agents = Option.getOrElse(AsyncResult.value(useAtomValue(agentsAtom)), () => [])
  const names = new Map(agents.map((agent) => [agent.id, agent.name]))

  return (
    <QueryState atom={agentRunsAtom} name="agent runs" pending={<IntelligenceSkeleton />}>
      {(runs) => {
        const rows = runs.map((run) => ({ ...run, name: names.get(run.agent) ?? run.agent }))
        const byId = new Map(rows.map((row) => [String(row.id), row]))

        return (
          <ResourceList
            listing={{
              ...agentRunList,
              actions: (row) => {
                const run = byId.get(String(row.id))

                return run && <RunActions run={run} label={run.name} />
              }
            }}
            record={agentRunRecord}
            rows={rows}
            selected={rows.find(({ id }) => id === runId)}
          />
        )
      }}
    </QueryState>
  )
}
