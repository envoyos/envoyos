/**
 * When alerts stop reaching the owner's channels. The hours are part of the default delivery rule.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Field, FieldError } from "@envoyos/ui/field"
import { useFormat } from "@envoyos/ui/format-provider"
import { MoonIcon } from "@envoyos/ui/icons"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { Switch } from "@envoyos/ui/switch"
import { useState } from "react"

import { TimeZoneSelect } from "../../../components/TimeZoneSelect.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { saveRule, scopeKey } from "../atoms/delivery.ts"
import { useDeliveryRule } from "../hooks/useDeliveryRule.ts"
import type { Preference } from "../model/deliveryRuleForm.ts"
import { FormDialog, SwitchLine } from "./FormDialog.tsx"
import { TimeField } from "./TimeField.tsx"

function QuietHoursDialog({ defaults, close }: { defaults: Preference | undefined; close: () => void }) {
  const { form, pending, failure } = useDeliveryRule({
    initial: defaults,
    quiet: true,
    receipt: "Quiet hours saved",
    close
  })

  return (
    <FormDialog
      title="Quiet hours"
      description="Alerts wait in your inbox until quiet hours end."
      action="Save"
      pending={pending}
      failure={failure}
      submit={() => void form.handleSubmit()}
      close={close}
    >
      <div className="grid grid-cols-2 gap-3">
        <form.Field name="start">
          {(field) => <TimeField label="From" value={field.state.value} change={field.handleChange} />}
        </form.Field>
        <form.Field name="end">
          {(field) => (
            <TimeField
              label="Until"
              value={field.state.value}
              change={field.handleChange}
              error={fieldError(field.state.meta)}
            />
          )}
        </form.Field>
      </div>
      <form.Field name="timezone">
        {(field) => {
          const error = fieldError(field.state.meta)

          return (
            <Field className="grid min-w-0 gap-1.5" invalid={!!error}>
              <span>Time zone</span>
              <TimeZoneSelect
                className="h-8 w-full"
                value={field.state.value}
                onBlur={field.handleBlur}
                change={field.handleChange}
              />
              {error && <FieldError role="alert">{error}</FieldError>}
            </Field>
          )
        }}
      </form.Field>
      <form.Field name="urgent">
        {(field) => (
          <SwitchLine label="Let urgent alerts through">
            <Switch checked={field.state.value} onCheckedChange={(checked) => field.handleChange(checked === true)} />
          </SwitchLine>
        )}
      </form.Field>
    </FormDialog>
  )
}

/**
 * The quiet hours row. The switch opens the dialog to turn them on and saves at once to turn them off.
 * @internal
 */
export function QuietHours({ defaults }: { defaults: Preference | undefined }) {
  const { notify } = useScreen()
  const format = useFormat()
  const [editing, edit] = useState(false)
  const save = useWrite(saveRule(defaults ? scopeKey(defaults) : "*/*"))

  const rule = defaults?.rule
  const quiet = rule?.quiet
  const failure = save.result._tag === "Failure" && !save.pending
    ? failureMessage(save.result) ?? "Couldn’t turn off quiet hours. Try again."
    : undefined

  const turnOff = () => {
    if (!defaults || !rule) return

    const { quiet: _quiet, ...rest } = rule
    void save.submit({ ...defaults, rule: rest }).then((exit) => {
      if (exit._tag === "Success") notify("Quiet hours are off")
    })
  }

  return (
    <>
      <SettingsList>
        <SettingsRow
          className="flex-nowrap"
          icon={<MoonIcon />}
          title="Quiet hours"
          hint={failure
            ? <span role="alert" className="text-danger">{failure}</span>
            : quiet
            ? format.clock(quiet.start) + " to " + format.clock(quiet.end) + ", " +
              rule.timezone.replaceAll("_", " ") + ". " +
              (rule.urgentBypass ? "Urgent alerts still reach you." : "Every alert waits.")
            : "Alerts can reach you at any time."}
        >
          {quiet && (
            <Button size="sm" variant="secondary" aria-label="Edit quiet hours" onClick={() => edit(true)}>Edit</Button>
          )}
          <Switch
            aria-label="Quiet hours"
            checked={!!quiet}
            disabled={save.pending}
            onCheckedChange={(checked) => checked === true ? edit(true) : turnOff()}
          />
        </SettingsRow>
      </SettingsList>
      {editing && <QuietHoursDialog defaults={defaults} close={() => edit(false)} />}
    </>
  )
}
