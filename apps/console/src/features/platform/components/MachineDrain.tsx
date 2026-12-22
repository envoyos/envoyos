/**
 * Drain a machine or return it to service.
 * @stability unstable
 * @since 0.0.1
 */
import { DeviceId } from "@envoyos/sdk/Identifiers"
import { Button } from "@envoyos/ui/button"
import { Option, Schema } from "effect"
import { useState } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { drainMachine } from "../atoms/machines.ts"
import type { Machine } from "../model/machine.ts"
import { machineActions } from "../model/machineActions.ts"

const decodeDevice = Schema.decodeOption(DeviceId)

/**
 * The drain or resume button of one machine, with its confirmation.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MachineDrain({ machine }: { machine: Machine }) {
  const device = decodeDevice(machine.id)
  if (Option.isNone(device)) return null

  return <Drain machine={machine} id={device.value} />
}

function Drain({ machine, id }: { machine: Machine; id: DeviceId }) {
  const { notify } = useScreen()
  const write = useWrite(drainMachine(id))
  const [open, setOpen] = useState(false)

  const action = machineActions.drain.available(machine)
    ? machineActions.drain
    : machineActions.enable.available(machine)
    ? machineActions.enable
    : undefined
  if (!action) return null

  const draining = action === machineActions.drain

  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>{action.label}</Button>
      {open && (
        <Confirm
          title={action.label + "?"}
          action={action.label}
          danger={action.danger}
          pending={write.pending}
          failure={write.failure && (failureMessage(write.result) ?? "Couldn’t change this machine. Try again.")}
          onCancel={() => {
            write.reset()
            setOpen(false)
          }}
          onConfirm={() =>
            void write.submit({ draining }).then((exit) => {
              if (exit._tag === "Failure") return

              notify(action.receipt)
              setOpen(false)
            })}
        >
          <p>
            {draining
              ? machine.label + " finishes its current jobs and takes no new ones until you resume it."
              : machine.label + " takes new jobs again."}
          </p>
        </Confirm>
      )}
    </>
  )
}
