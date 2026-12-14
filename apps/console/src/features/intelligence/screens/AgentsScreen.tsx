/**
 * Installation and application emergency controls.
 * @stability unstable
 * @since 0.0.1
 */
import { definition } from "@envoyos/protocol/Agents"
import { Schema } from "effect"

import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { AgentControl } from "../components/AgentPolicy.tsx"
import { usd } from "../model/spend.ts"

/** @internal */
export function AgentsScreen() {
  const { rows } = useScreen()
  const paused = rows.some((row) => row.globalPaused)
  const items = rows.map((row) => ({
    ...row,
    status: paused || row.paused ? "Paused" : "Active",
    ...(Schema.is(definition)(row.definition) && { model: row.definition.profile, perRun: usd(row.definition.maxCost) })
  }))

  return (
    <ResourceList rows={items}>
      <header className="mx-3 mt-4 flex flex-wrap items-center justify-between gap-2 @min-[720px]:mx-[22px]">
        <p className={paused ? "text-xs text-warning-fg" : "text-xs text-fg-muted"}>
          {paused ? "All agent runs are paused." : "Review limits and tool permissions in each agent’s menu."}
        </p>
        <AgentControl paused={paused} />
      </header>
    </ResourceList>
  )
}
