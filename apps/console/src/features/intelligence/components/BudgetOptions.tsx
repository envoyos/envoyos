/**
 * The budget dialog's rarely changed settings: what happens at the limit, a narrower scope and other limits.
 * @stability unstable
 * @since 0.0.1
 */
import { Provider, workloads } from "@envoyos/protocol/ai/Profiles"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { InputAddon, InputGroup, InputGroupInput } from "@envoyos/ui/input"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { Switch } from "@envoyos/ui/switch"
import { AsyncResult } from "effect/reactivity"

import { Choice } from "../../../components/Choice.tsx"
import { fieldError } from "../../../lib/fieldError.ts"
import { providerLabel } from "../../../lib/providers.ts"
import { agentsAtom } from "../atoms/agents.ts"
import { profilesAtom } from "../atoms/profiles.ts"
import type { BudgetForm } from "../hooks/useBudgetForm.ts"
import { roleTitle } from "../model/roles.ts"

const limits = [
  ["requests", "Requests", "", "numeric"],
  ["tokens", "Tokens", "", "numeric"],
  ["perRequest", "Most per request", "$", "decimal"]
] as const

const switches = [
  ["notifyOnly", "Only warn me, never block"],
  ["paused", "Block everything it covers now"]
] as const

/**
 * The fields under "More options". `fixed` hides the scope, which a saved budget cannot change.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BudgetOptions({ form, fixed }: { form: BudgetForm; fixed: boolean }) {
  return (
    <div className="grid gap-4 pb-1">
      {!fixed && <Scope form={form} />}
      <div className="grid grid-cols-2 items-start gap-3">
        <form.Field name="notifyAt">
          {(field) => (
            <Field className="min-w-0" invalid={!!fieldError(field.state.meta)}>
              <FieldLabel>Warn me at</FieldLabel>
              <InputGroup>
                <InputGroupInput
                  className="tabular-nums"
                  inputMode="numeric"
                  placeholder="Never"
                  value={field.state.value}
                  onChange={(event) => field.handleChange(event.currentTarget.value)}
                />
                <InputAddon>%</InputAddon>
              </InputGroup>
              {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
            </Field>
          )}
        </form.Field>
        {limits.map(([name, label, unit, mode]) => (
          <form.Field key={name} name={name}>
            {(field) => (
              <Field className="min-w-0" invalid={!!fieldError(field.state.meta)}>
                <FieldLabel>{label}</FieldLabel>
                <InputGroup>
                  {unit && <InputAddon>{unit}</InputAddon>}
                  <InputGroupInput
                    className="tabular-nums"
                    inputMode={mode}
                    placeholder="No limit"
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.currentTarget.value)}
                  />
                </InputGroup>
                {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
              </Field>
            )}
          </form.Field>
        ))}
      </div>
      {switches.map(([name, label]) => (
        <form.Field key={name} name={name}>
          {(field) => (
            <label className="flex cursor-pointer items-center justify-between gap-3 text-[13px] font-medium">
              {label}
              <Switch
                checked={field.state.value}
                onCheckedChange={(checked) => field.handleChange(checked === true)}
              />
            </label>
          )}
        </form.Field>
      ))}
    </div>
  )
}

function Scope({ form }: { form: BudgetForm }) {
  const agents = useAtomValue(agentsAtom)
  const profiles = useAtomValue(profilesAtom)

  const saved = AsyncResult.isSuccess(profiles) ? profiles.value : []
  const roles = [...workloads, ...saved.flatMap((profile) => profile.roles ?? [])].map(({ role }) => role)
  const unique = (values: ReadonlyArray<string>, title: (value: string) => string) =>
    [...new Set(values)].map((id) => ({ id, name: title(id) }))

  const choices = [
    {
      name: "role",
      label: "Task",
      any: "Any task",
      loading: AsyncResult.isInitial(profiles),
      options: unique(roles, (role) => roleTitle(role))
    },
    {
      name: "agent",
      label: "Agent",
      any: "Any agent",
      loading: AsyncResult.isInitial(agents),
      options: AsyncResult.isSuccess(agents) ? agents.value.map(({ id, name }) => ({ id: String(id), name })) : []
    },
    {
      name: "provider",
      label: "Provider",
      any: "Any provider",
      loading: false,
      options: Provider.literals.map((id) => ({
        id,
        name: providerLabel("model", id),
        icon: (
          <span className="grid size-4 shrink-0 place-items-center [&>*]:size-4">
            <ProviderMark provider={id} />
          </span>
        )
      }))
    },
    {
      name: "model",
      label: "Model",
      any: "Any model",
      loading: AsyncResult.isInitial(profiles),
      options: unique(saved.map(({ model }) => model), (model) => model)
    }
  ] as const

  return (
    <div className="grid grid-cols-2 items-start gap-3">
      {choices.map(({ name, label, any, loading, options }) => (
        <form.Field key={name} name={name}>
          {(field) => (
            <Choice
              label={label}
              loading={loading}
              value={field.state.value}
              change={field.handleChange}
              options={[{ id: "", name: any }, ...options]}
              error={fieldError(field.state.meta)}
            />
          )}
        </form.Field>
      ))}
      {(AsyncResult.isFailure(agents) || AsyncResult.isFailure(profiles)) && (
        <p role="alert" className="col-span-full text-xs text-danger-fg">
          Some choices couldn’t load. Close this and try again to narrow the budget.
        </p>
      )}
    </div>
  )
}
