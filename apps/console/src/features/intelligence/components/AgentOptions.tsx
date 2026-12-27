/**
 * The agent settings few owners change: the data it may see and the limits of one run.
 * @stability unstable
 * @since 0.0.1
 */
import { Checkbox } from "@envoyos/ui/checkbox"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { NumberInput } from "@envoyos/ui/number-input"

import { Choice } from "../../../components/Choice.tsx"
import { fieldError } from "../../../lib/fieldError.ts"
import { humanize } from "../../../lib/humanize.ts"
import type { AgentFormState } from "../hooks/useAgentForm.ts"
import type { Application, ModelChoice } from "../model/agentAccess.ts"

/**
 * The fields under "More options". Tool uses matter only once the agent has a tool.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AgentOptions({ form, app, choice }: {
  form: AgentFormState
  app: Application
  choice: ModelChoice | undefined
}) {
  const limits = [
    { name: "seconds", label: "Time limit", unit: "sec", max: 86400 },
    { name: "turns", label: "Turns", max: 64 },
    { name: "calls", label: "Tool uses", max: 32 },
    { name: "tokens", label: "Tokens per turn", max: Math.min(choice?.item.maxTokens ?? 65536, 65536) }
  ] as const

  return (
    <>
      <div className="grid items-start gap-3 sm:grid-cols-3">
        {limits.map(({ name, label, max, ...unit }) => (
          <form.Field key={name} name={name}>
            {(field) => (
              <Field invalid={!!fieldError(field.state.meta)}>
                <FieldLabel>{label}</FieldLabel>
                <NumberInput
                  {...unit}
                  aria-label={label}
                  min={1}
                  max={max}
                  value={field.state.value === "" ? null : Number(field.state.value)}
                  onValueChange={(value) => field.handleChange(value === null ? "" : String(value))}
                />
                {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
              </Field>
            )}
          </form.Field>
        ))}
        <form.Field name="privacy">
          {(field) => (
            <Choice
              label="Data it may see"
              options={choice?.privacy.map((id) => ({ id, name: humanize(id) })) ?? []}
              value={field.state.value}
              change={field.handleChange}
              error={fieldError(field.state.meta)}
            />
          )}
        </form.Field>
      </div>
      {!!app.setup?.length && (
        <form.Field name="setup">
          {(field) => (
            <div className="grid gap-2">
              {app.setup?.map((slot) => (
                <label key={slot} className="flex cursor-pointer items-center gap-2">
                  <Checkbox
                    checked={field.state.value.includes(slot)}
                    onCheckedChange={(on) =>
                      field.handleChange(
                        on ? [...field.state.value, slot] : field.state.value.filter((name) => name !== slot)
                      )}
                  />
                  It may ask you to connect an account for {humanize(slot).toLowerCase()}
                </label>
              ))}
            </div>
          )}
        </form.Field>
      )}
    </>
  )
}
