/**
 * Create and edit AI spending limits for an app, role, provider, model or agent.
 * @stability unstable
 * @since 0.0.1
 */
import { budget } from "@envoyos/protocol/ai/Budgets"
import { providers, workloads } from "@envoyos/protocol/ai/Profiles"
import { AppMark, appName } from "@envoyos/react-host/AppLabel"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { ChevronRightIcon, WalletIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@envoyos/ui/select"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Switch } from "@envoyos/ui/switch"
import { useForm } from "@tanstack/react-form"
import { Exit, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useMemo } from "react"

import { useInstalledApps } from "../../../hooks/useInstalledApps.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage, failureTag } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { providerLabel } from "../../../lib/providers.ts"
import { serviceApp } from "../../platform/model/serviceApp.ts"
import { agentsAtom } from "../atoms/agents.ts"
import { budgetsAtom, saveBudget } from "../atoms/budgets.ts"
import { profilesAtom } from "../atoms/profiles.ts"
import { budgetForm, type BudgetFormValues } from "../model/budgetForm.ts"
import { roleTitle } from "../model/roles.ts"
import { samePolicy } from "../model/spend.ts"

function scopeValue(name: string, value: string, labels: Map<string, string>) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-2 text-left">
      {value && name === "app" && <AppMark app={value} />}
      {value && name === "provider" && (
        <span className="[&>*]:size-3.5">
          <ProviderMark provider={value} />
        </span>
      )}
      <span className={["provider", "app", "period"].includes(name) ? "truncate capitalize" : "truncate"}>
        {name === "provider" && value
          ? providerLabel("model", value)
          : name === "app" && value
          ? (labels.get(value) ?? appName(value))
          : name === "role" && value
          ? roleTitle(value)
          : (labels.get(value) ?? value) || "All"}
      </span>
    </span>
  )
}

/**
 * Editing keeps the server's scope key fixed. Creating a duplicate would replace the existing budget.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BudgetDialog({ initial, close }: { initial?: typeof budget.Type | undefined; close: () => void }) {
  const { view, notify } = useScreen()
  const { applications: apps } = useInstalledApps()
  const agents = useAtomValue(agentsAtom)
  const models = useAtomValue(profilesAtom)
  const budgets = Option.getOrElse(AsyncResult.value(useAtomValue(budgetsAtom)), () => [])
  const reloadBudgets = useAtomRefresh(budgetsAtom)
  const save = useWrite(saveBudget)

  const pending = {
    app: apps._tag === "Initial",
    agent: AsyncResult.isInitial(agents),
    model: AsyncResult.isInitial(models),
    role: AsyncResult.isInitial(models),
    period: false,
    provider: false
  }

  const applications = apps._tag === "Success" ? apps.value.map(serviceApp) : []
  const labels = new Map(applications.map(({ id, name }) => [id, name]))
  const agentList = AsyncResult.isSuccess(agents) ? agents.value : []
  for (const agent of agentList) labels.set(agent.id, agent.name)
  const profiles = AsyncResult.isSuccess(models) ? models.value : []
  const roles = profiles.flatMap((profile) => profile.roles?.map(({ role }) => role) ?? [])

  // Editing keeps the scope, so only a new budget can collide with an existing one.
  const schema = useMemo(
    () => budgetForm(initial ? undefined : (row) => budgets.some(({ config }) => samePolicy(config, row))),
    [initial, budgets]
  )
  const defaultValues: typeof BudgetFormValues.Encoded = initial
    ? Schema.encodeSync(schema)(initial)
    : {
      app: view.app ?? "",
      agent: "",
      provider: "",
      role: "",
      model: "",
      period: "month",
      limit: "",
      notifyOnly: false,
      paused: false,
      requests: "",
      tokens: "",
      notifyAt: "80",
      perRequest: ""
    }

  const form = useForm({
    defaultValues,
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) =>
      save.submit(Schema.decodeSync(schema)(value)).then((exit) => {
        if (Exit.isFailure(exit)) return

        notify("Budget saved")
        close()
      })
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !save.pending) close()
      }}
    >
      <DialogContent className="sm:w-[480px]" showClose={!save.pending}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <WalletIcon size={16} className="text-icon" />
            {initial ? "Edit budget" : "New budget"}
          </DialogTitle>
          <DialogDescription>
            All matching limits apply. Periods reset at midnight UTC. Weeks start on Monday.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <DialogBody className="grid grid-cols-1 gap-4 text-[13px]">
            {(apps._tag === "Failure" || AsyncResult.isFailure(agents) || AsyncResult.isFailure(models)) && (
              <p role="alert" className="text-xs text-danger">
                Some options couldn’t load. Check which requests this budget covers before saving.
              </p>
            )}
            <div className="grid grid-cols-2 gap-3">
              {([
                [
                  "app",
                  "Application",
                  apps._tag === "Success" ? [...applications.map((item) => item.id), "system"] : ["system"]
                ],
                ["period", "Period", budget.fields.period.literals],
                ["role", "Role", [...workloads.map((item) => item.role), ...roles]],
                ["agent", "Agent", agentList.map(({ id }) => String(id))],
                ["provider", "Provider", providers.literals],
                ["model", "Model", profiles.map(({ model }) => model)]
              ] as const).map(([name, label, options]) => (
                <form.Field key={name} name={name}>
                  {(field) => (
                    <Field className="min-w-0" invalid={!!fieldError(field.state.meta)}>
                      <FieldLabel>{label}</FieldLabel>
                      <Select<string>
                        disabled={!!initial || pending[name]}
                        value={field.state.value}
                        onValueChange={(value) => {
                          if (value !== null) field.handleChange(value)
                        }}
                      >
                        <SelectTrigger
                          className="h-8 w-full data-disabled:opacity-75"
                          aria-label={label}
                          aria-busy={pending[name]}
                        >
                          {pending[name]
                            ? <SkeletonBox height={12} width="55%" />
                            : scopeValue(name, field.state.value, labels)}
                        </SelectTrigger>
                        <SelectContent>
                          {name !== "period" && <SelectItem value="">All</SelectItem>}
                          {[...new Set(options)].map((option) => (
                            <SelectItem key={option} value={option}>{scopeValue(name, option, labels)}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {fieldError(field.state.meta) && (
                        <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>
                      )}
                    </Field>
                  )}
                </form.Field>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <form.Field name="limit">
                {(field) => (
                  <Field invalid={!!fieldError(field.state.meta)}>
                    <FieldLabel>Limit (USD)</FieldLabel>
                    <Input
                      inputMode="decimal"
                      placeholder="10.00"
                      value={field.state.value}
                      onChange={(event) => field.handleChange(event.currentTarget.value)}
                    />
                    {fieldError(field.state.meta) && (
                      <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>
                    )}
                  </Field>
                )}
              </form.Field>
              <form.Field name="notifyAt">
                {(field) => (
                  <Field invalid={!!fieldError(field.state.meta)}>
                    <FieldLabel>Inbox alert (%)</FieldLabel>
                    <Input
                      inputMode="numeric"
                      placeholder="Off"
                      value={field.state.value}
                      onChange={(event) => field.handleChange(event.currentTarget.value)}
                    />
                    {fieldError(field.state.meta) && (
                      <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>
                    )}
                  </Field>
                )}
              </form.Field>
            </div>
            <details
              className="group border-y border-hairline py-3"
              open={initial?.requests !== undefined || initial?.tokens !== undefined ||
                initial?.perRequest !== undefined}
            >
              <summary className="flex cursor-pointer list-none items-center gap-1.5 text-fg-muted hover:text-fg">
                <ChevronRightIcon size={14} className="group-open:rotate-90" />Advanced limits
              </summary>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {(["requests", "tokens"] as const).map((name) => (
                  <form.Field key={name} name={name}>
                    {(field) => (
                      <Field className="min-w-0" invalid={!!fieldError(field.state.meta)}>
                        <FieldLabel className="text-xs">
                          {name === "requests" ? "Requests" : "Tokens"} per period
                        </FieldLabel>
                        <Input
                          inputMode="numeric"
                          placeholder="Unlimited"
                          value={field.state.value}
                          onChange={(event) => field.handleChange(event.currentTarget.value)}
                        />
                        {fieldError(field.state.meta) && (
                          <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>
                        )}
                      </Field>
                    )}
                  </form.Field>
                ))}
                <form.Field name="perRequest">
                  {(field) => (
                    <Field
                      className="col-span-full min-w-0 sm:col-span-1"
                      invalid={!!fieldError(field.state.meta)}
                    >
                      <FieldLabel className="text-xs">Per request (USD)</FieldLabel>
                      <Input
                        inputMode="decimal"
                        placeholder="Unlimited"
                        value={field.state.value}
                        onChange={(event) => field.handleChange(event.currentTarget.value)}
                      />
                      {fieldError(field.state.meta) && (
                        <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>
                      )}
                    </Field>
                  )}
                </form.Field>
              </div>
            </details>
            {(["notifyOnly", "paused"] as const).map((name) => (
              <form.Field key={name} name={name}>
                {(field) => (
                  <label className="flex cursor-pointer flex-row-reverse items-center justify-between gap-2">
                    <Switch
                      checked={field.state.value}
                      onCheckedChange={(checked) => field.handleChange(checked === true)}
                    />
                    {name === "paused" ? "Pause all matching requests" : "Notify me instead of blocking overages"}
                  </label>
                )}
              </form.Field>
            ))}
            {save.failure && (
              <p role="alert" className="text-danger">
                {failureMessage(save.result) ?? "Couldn’t save the budget. Check your connection and try again."}
                {failureTag(save.result) === "Conflict" && (
                  <Button
                    type="button"
                    className="ml-2"
                    size="sm"
                    variant="ghost"
                    onClick={reloadBudgets}
                  >
                    Reload budgets
                  </Button>
                )}
              </p>
            )}
          </DialogBody>
          <DialogFooter className="flex-row justify-end border-t border-hairline pt-3 pb-4 max-sm:[&_button]:h-9">
            <DialogClose size="md" disabled={save.pending}>Cancel</DialogClose>
            <Button type="submit" loading={save.pending} disabled={save.pending}>Save budget</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
