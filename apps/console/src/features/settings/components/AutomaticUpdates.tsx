/**
 * Whether apps update by themselves, and when.
 * @stability unstable
 * @since 0.0.1
 */
import type { Request } from "@envoyos/protocol/Agent"
import type { UpdatePolicy } from "@envoyos/protocol/Updates"
import { Button } from "@envoyos/ui/button"
import { Field } from "@envoyos/ui/field"
import { useFormat } from "@envoyos/ui/format-provider"
import { ClockIcon } from "@envoyos/ui/icons"
import { SettingsRow } from "@envoyos/ui/settings-list"
import { Switch } from "@envoyos/ui/switch"
import { TimePicker } from "@envoyos/ui/time-picker"
import { useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { TimeZoneSelect } from "../../../components/TimeZoneSelect.tsx"
import { FormDialog } from "./FormDialog.tsx"

type Policy = typeof UpdatePolicy.Type

const releases = [
  { id: "patch", name: "Small fixes only" },
  { id: "stable", name: "Every release" },
  { id: "beta", name: "Every release and beta" }
] as const

const checks = [
  { id: "1", hours: 1, name: "Every hour" },
  { id: "6", hours: 6, name: "Every 6 hours" },
  { id: "12", hours: 12, name: "Twice a day" },
  { id: "24", hours: 24, name: "Once a day" }
] as const

const automatic = (policy: Policy) => policy.mode !== "manual" && policy.mode !== "pinned"

function ScheduleDialog({ policy, disabled, save, close }: {
  policy: Policy
  disabled: boolean
  save: (policy: Policy) => void
  close: () => void
}) {
  const [draft, edit] = useState<Policy>(() =>
    automatic(policy) ? policy : {
      ...policy,
      mode: "stable",
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone
    }
  )

  return (
    <FormDialog
      title="Update apps automatically"
      description="Apps update one at a time. An update that wants new access or settings waits for you."
      action={automatic(policy) ? "Save" : "Turn on"}
      pending={false}
      failure={undefined}
      submit={() => {
        if (disabled) return

        save(draft)
        close()
      }}
      close={close}
    >
      <Choice
        label="Install"
        options={releases}
        value={draft.mode}
        change={(id) => {
          const release = releases.find((item) => item.id === id)
          if (release) edit({ ...draft, mode: release.id })
        }}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field className="grid min-w-0 gap-1.5">
          <span>At</span>
          <TimePicker
            className="h-8 w-full"
            aria-label="At"
            step={60}
            value={draft.hour * 60}
            onValueChange={(minutes) => edit({ ...draft, hour: Math.floor(minutes / 60) })}
          />
        </Field>
        <Field className="grid min-w-0 gap-1.5">
          <span>Time zone</span>
          <TimeZoneSelect className="h-8 w-full" value={draft.zone} change={(zone) => edit({ ...draft, zone })} />
        </Field>
      </div>
      <Choice
        label="Look for updates"
        options={checks}
        value={String(draft.frequency)}
        change={(id) => {
          const check = checks.find((item) => item.id === id)
          if (check) edit({ ...draft, frequency: check.hours })
        }}
      />
    </FormDialog>
  )
}

/**
 * The automatic updates row. The switch opens the dialog to turn them on and saves at once to turn them off.
 * @internal
 */
export function AutomaticUpdates({ policy, disabled, send }: {
  policy: Policy
  disabled: boolean
  send: (request: typeof Request.Type) => void
}) {
  const format = useFormat()
  const [editing, edit] = useState(false)

  const on = automatic(policy)
  const save = (next: Policy) => send({ action: "policy", policy: next })

  return (
    <SettingsRow
      className="flex-nowrap"
      icon={<ClockIcon />}
      title="Update apps automatically"
      hint={on
        ? "At " + format.clock(policy.hour * 60) + ", " + policy.zone.replaceAll("_", " ")
        : "You choose when each app updates."}
    >
      {on && (
        <Button
          size="sm"
          variant="secondary"
          aria-label="Edit automatic updates"
          disabled={disabled}
          onClick={() => edit(true)}
        >
          Edit
        </Button>
      )}
      <Switch
        aria-label="Update apps automatically"
        checked={on}
        disabled={disabled}
        onCheckedChange={(checked) => checked === true ? edit(true) : save({ ...policy, mode: "manual" })}
      />
      {editing && <ScheduleDialog policy={policy} disabled={disabled} save={save} close={() => edit(false)} />}
    </SettingsRow>
  )
}
