/**
 * Confirm a change of the EnvoyOS version, now or at night.
 * @stability unstable
 * @since 0.0.1
 */
import type { Installation, ReleaseAction } from "@envoyos/protocol/Installation"
import { Field } from "@envoyos/ui/field"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"
import { TimePicker } from "@envoyos/ui/time-picker"
import { type ReactNode, useState } from "react"

import { TimeZoneSelect } from "../../../components/TimeZoneSelect.tsx"
import { FormDialog } from "./FormDialog.tsx"

type Status = typeof Installation.Type
type Change = typeof ReleaseAction.Type

type Props = {
  status: Status
  pending: boolean
  failure: ReactNode
  send: (change: Change) => void
  close: () => void
}

/**
 * Installs the available release now, or at an hour the owner picks.
 * @internal
 */
export function SystemUpdateDialog({ status, pending, failure, send, close, available, approval }: Props & {
  available: string
  approval: string
}) {
  const [later, wait] = useState(false)
  const [hour, setHour] = useState(3)
  const [zone, setZone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone)

  return (
    <FormDialog
      title={"Update to " + available + "?"}
      description="Your workspace is away for a few minutes. EnvoyOS makes and tests a backup first."
      action={later ? "Schedule" : "Update"}
      pending={pending}
      failure={failure}
      submit={() =>
        send(
          later
            ? { action: "schedule", version: available, approval, hour, zone }
            : { action: "apply", version: available, approval }
        )}
      close={close}
    >
      {status.notes && <p className="whitespace-pre-line text-fg-muted wrap-anywhere">{status.notes}</p>}
      {!!status.migrations && (
        <p className="text-fg-muted">
          This version stores data differently. If you go back later, you lose what you added after the update.
        </p>
      )}
      <SegmentedControl
        block
        aria-label="When"
        value={later ? "later" : "now"}
        onValueChange={(next) => wait(next === "later")}
      >
        <SegmentedControlItem value="now">Now</SegmentedControlItem>
        <SegmentedControlItem value="later">Later</SegmentedControlItem>
      </SegmentedControl>
      {later && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field className="grid min-w-0 gap-1.5">
            <span>At</span>
            <TimePicker
              className="h-8 w-full"
              aria-label="At"
              step={60}
              value={hour * 60}
              onValueChange={(minutes) => setHour(Math.floor(minutes / 60))}
            />
          </Field>
          <Field className="grid min-w-0 gap-1.5">
            <span>Time zone</span>
            <TimeZoneSelect className="h-8 w-full" value={zone} change={setZone} />
          </Field>
        </div>
      )}
    </FormDialog>
  )
}

/**
 * Goes back to the version before the last update.
 * @internal
 */
export function SystemRollbackDialog({ status, pending, failure, send, close, rollback }: Props & {
  rollback: NonNullable<Status["rollback"]>
}) {
  return (
    <FormDialog
      title={"Go back to " + rollback.version + "?"}
      description={"Your data stays, and your workspace is away for a few minutes. " +
        (status.mode === "auto" ? "Automatic updates skip " + status.version + "." : "")}
      action="Go back"
      pending={pending}
      failure={failure}
      submit={() => send({ action: "rollback", version: rollback.version, approval: rollback.approval })}
      close={close}
    />
  )
}
