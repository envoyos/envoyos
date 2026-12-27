/**
 * The owner's agents, and the switch that pauses all of them.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { PlusIcon } from "@envoyos/ui/icons"
import { IllustrationPeople } from "@envoyos/ui/illustrations/identity"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { Collection } from "../../../components/Collection.tsx"
import { CollectionSkeleton } from "../../../components/CollectionSkeleton.tsx"
import { EmptyState } from "../../../components/EmptyState.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { humanize } from "../../../lib/humanize.ts"
import { agentRunsAtom, agentsAtom } from "../atoms/agents.ts"
import { profilesAtom } from "../atoms/profiles.ts"
import { AgentActions } from "../components/AgentActions.tsx"
import { AgentSetup } from "../components/AgentSetup.tsx"
import { PauseAgents } from "../components/PauseAgents.tsx"
import { agentList, agentModel, type AgentRow } from "../model/agentListings.tsx"

/**
 * List agents with their model and limit, and create, change, pause or remove them.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AgentsScreen() {
  const [creating, setCreating] = useState(false)
  const models = Option.getOrElse(AsyncResult.value(useAtomValue(profilesAtom)), () => [])
  const runs = Option.getOrElse(AsyncResult.value(useAtomValue(agentRunsAtom)), () => [])

  const add = (
    <Button size="sm" onClick={() => setCreating(true)}>
      <PlusIcon size={14} />New agent
    </Button>
  )

  return (
    <>
      <QueryState atom={agentsAtom} name="agents" pending={<CollectionSkeleton />}>
        {(agents) => {
          if (!agents.length) {
            return (
              <EmptyState
                illustration={<IllustrationPeople />}
                title="No agents yet"
                body="An agent does a job for you, such as sorting your mail, and asks before it changes anything."
                actions={add}
              />
            )
          }

          const paused = agents.some((agent) => agent.globalPaused)
          const rows = agents.map((agent): AgentRow => ({
            ...agent,
            status: paused || agent.paused ? "Paused" : "Active",
            model: agentModel(agent, models),
            lastRun: runs.find((run) => run.agent === agent.id)?.created
          }))

          return (
            <Collection
              toolbar={
                <>
                  <PauseAgents paused={paused} />
                  {add}
                </>
              }
              listing={{
                ...agentList,
                name: (row) => humanize(row.name),
                actions: (row) => <AgentActions agent={row} />
              }}
              rows={rows}
            />
          )
        }}
      </QueryState>
      {creating && <AgentSetup close={() => setCreating(false)} />}
    </>
  )
}
