/**
 * Installation and application emergency controls.
 * @stability unstable
 * @since 0.0.1
 */
import { definition } from "@envoyos/protocol/Agents"
import { Button } from "@envoyos/ui/button"
import { PlusIcon } from "@envoyos/ui/icons"
import { Schema } from "effect"
import { useState } from "react"
import { AgentSetup } from "../components/AgentSetup.tsx"

import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { AgentControl } from "../components/AgentPolicy.tsx"
import { usd } from "../model/spend.ts"

/** @internal */
export function AgentsScreen() {
  const [creating, setCreating] = useState(false)
  const { rows } = useScreen()
  const paused = rows.some((row) => row.globalPaused)
  const items = rows.map((row) => ({
    ...row,
    status: paused || row.paused ? "Paused" : "Active",
    ...(Schema.is(definition)(row.definition) && { model: row.definition.profile, perRun: usd(row.definition.maxCost) })
  }))

  return (
    <>
      <ResourceList
        rows={items}
        header={
          <header className="mx-3 mt-4 flex flex-wrap items-center justify-end gap-2 @min-[720px]:mx-[22px]">
            {paused && <p className="mr-auto text-xs text-warning-fg">All agent runs are paused.</p>}
            <AgentControl paused={paused} />
            <Button size="sm" onClick={() => setCreating(true)}>
              <PlusIcon />New agent
            </Button>
          </header>
        }
      />
      {creating && <AgentSetup close={() => setCreating(false)} />}
    </>
  )
}
