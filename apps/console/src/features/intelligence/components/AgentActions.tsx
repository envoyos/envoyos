/**
 * What the owner can do with one agent.
 * @stability unstable
 * @since 0.0.1
 */
import { DropdownMenuItem, DropdownMenuSeparator } from "@envoyos/ui/dropdown-menu"
import { Exit } from "effect"
import { useState } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { RowMenu } from "../../../components/RowMenu.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { humanize } from "../../../lib/humanize.ts"
import { revokeAgent } from "../atoms/agents.ts"
import type { AgentRow } from "../model/agentListings.tsx"
import { AgentDetails } from "./AgentDetails.tsx"
import { AgentSetup } from "./AgentSetup.tsx"

function RemoveAgent({ agent, close }: { agent: AgentRow; close: () => void }) {
  const { notify } = useScreen()
  const revoke = useWrite(revokeAgent(agent.id))

  return (
    <Confirm
      title={"Remove " + humanize(agent.name) + "?"}
      action="Remove agent"
      danger
      pending={revoke.pending}
      failure={revoke.message()}
      onCancel={close}
      onConfirm={() =>
        void revoke.submit({ revision: agent.revision }).then((exit) => {
          if (Exit.isFailure(exit)) return

          notify("Agent removed")
          close()
        })}
    >
      <p>The app can no longer run it. Its past runs stay in the list.</p>
    </Confirm>
  )
}

/**
 * The row menu for one agent: its details with its recent runs, edit and remove.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AgentActions({ agent }: { agent: AgentRow }) {
  const [open, setOpen] = useState<"details" | "edit" | "remove">()

  const close = () => setOpen(undefined)

  return (
    <>
      <RowMenu label={humanize(agent.name)}>
        <DropdownMenuItem onSelect={() => setOpen("details")}>Details</DropdownMenuItem>
        {agent.definition !== undefined && (
          <DropdownMenuItem onSelect={() => setOpen("edit")}>Edit agent</DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => setOpen("remove")}>Remove agent</DropdownMenuItem>
      </RowMenu>
      {open === "details" && <AgentDetails agent={agent} close={close} />}
      {open === "edit" && <AgentSetup current={agent} close={close} />}
      {open === "remove" && <RemoveAgent agent={agent} close={close} />}
    </>
  )
}
