import { stages } from "@envoyos/agents/Runner"
import { Effect } from "effect"

/** Runs each agent scheduler stage once, in the order a quiet scheduler reaches them, and waits for claimed steps. */
export const agentPass = (apps: ReadonlyArray<string>) => {
  const { expire, dispatch, join, claim } = stages(apps)

  return Effect.all([expire, dispatch, join, claim], { discard: true })
}
