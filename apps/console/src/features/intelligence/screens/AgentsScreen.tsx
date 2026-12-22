/**
 * Installation and application emergency controls.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { PlusIcon } from "@envoyos/ui/icons"
import { useState } from "react"

import { CollectionSkeleton } from "../../../components/CollectionSkeleton.tsx"
import { PageColumn, PageHeader } from "../../../components/PageHeader.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { humanize } from "../../../lib/humanize.ts"
import { agentsAtom } from "../atoms/agents.ts"
import { AgentActions, AgentControl } from "../components/AgentPolicy.tsx"
import { AgentSetup } from "../components/AgentSetup.tsx"
import { agentList } from "../model/listings.ts"

/**
 * List agents with their pause state, and pause or create them.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AgentsScreen() {
  const format = useFormat()
  const [creating, setCreating] = useState(false)

  return (
    <>
      <QueryState atom={agentsAtom} name="agents" pending={<CollectionSkeleton />}>
        {(agents) => {
          const paused = agents.some((agent) => agent.globalPaused)
          const rows = agents.map((agent) => ({
            ...agent,
            status: paused || agent.paused ? "Paused" : "Active",
            version: agent.revision,
            ...(agent.definition &&
              {
                modelRole: humanize(agent.definition.profile),
                perRun: format.money(agent.definition.maxCost, { exact: true })
              })
          }))
          const byId = new Map(agents.map((agent) => [String(agent.id), agent]))

          return (
            <ResourceList
              listing={{
                ...agentList,
                actions: (row) => {
                  const agent = byId.get(String(row.id))

                  return agent && <AgentActions agent={agent} />
                }
              }}
              rows={rows}
              header={
                <PageColumn kind="list">
                  <PageHeader
                    actions={
                      <>
                        <AgentControl paused={paused} />
                        <Button size="sm" onClick={() => setCreating(true)}>
                          <PlusIcon />New agent
                        </Button>
                      </>
                    }
                  >
                    {paused && <p className="text-xs text-warning-fg">All agent runs are paused.</p>}
                  </PageHeader>
                </PageColumn>
              }
            />
          )
        }}
      </QueryState>
      {creating && <AgentSetup close={() => setCreating(false)} />}
    </>
  )
}
