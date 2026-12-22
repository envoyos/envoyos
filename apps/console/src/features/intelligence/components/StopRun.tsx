/**
 * Cancel an agent run that has not finished.
 * @stability unstable
 * @since 0.0.1
 */
import type { AgentRun } from "@envoyos/api/Agents"
import { Button } from "@envoyos/ui/button"
import { DropdownMenuItem } from "@envoyos/ui/dropdown-menu"
import { Exit } from "effect"
import { useState } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { RowMenu } from "../../../components/RowMenu.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { stopAgentRun } from "../atoms/agents.ts"

type Run = typeof AgentRun.Type

const active: ReadonlyArray<Run["status"]> = ["running", "queued", "waiting_children", "waiting_approval"]

/**
 * Whether the run can still be cancelled.
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const isActive = (run: Run) => active.includes(run.status)

function StopConfirm({ run, close }: { run: Run; close: () => void }) {
  const { notify } = useScreen()
  const stop = useWrite(stopAgentRun(run.id))

  return (
    <Confirm
      title="Cancel agent run?"
      action="Cancel run"
      danger
      pending={stop.pending}
      failure={stop.failure ? failureMessage(stop.result) ?? "Couldn’t cancel the run. Try again." : undefined}
      onCancel={close}
      onConfirm={() =>
        void stop.submit().then((exit) => {
          if (Exit.isFailure(exit)) return

          notify("Cancellation requested")
          close()
        })}
    >
      <p>The run stops after its current step. Work it already did stays done.</p>
    </Confirm>
  )
}

/**
 * The row menu for an active run.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RunActions({ run, label }: { run: Run; label: string }) {
  const [open, setOpen] = useState(false)

  if (!isActive(run)) return null

  return (
    <>
      <RowMenu label={label}>
        <DropdownMenuItem onSelect={() => setOpen(true)}>Cancel run</DropdownMenuItem>
      </RowMenu>
      {open && <StopConfirm run={run} close={() => setOpen(false)} />}
    </>
  )
}

/**
 * The cancel button on the run page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function StopRun({ run }: { run: Run }) {
  const [open, setOpen] = useState(false)

  if (!isActive(run)) return null

  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>Cancel run</Button>
      {open && <StopConfirm run={run} close={() => setOpen(false)} />}
    </>
  )
}
