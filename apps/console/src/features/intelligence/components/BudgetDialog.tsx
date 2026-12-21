import { budget } from "@envoyos/protocol/ai/Budgets"
import { providers, workloads } from "@envoyos/protocol/ai/Profiles"
import { AppMark, appName } from "@envoyos/react-host/AppLabel"
import { useMutation, useQuery } from "@envoyos/react/Requests"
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
import { Predicate, Schema } from "effect"
import { useMemo, useState } from "react"
import { budgetForm, type BudgetFormValues } from "../model/budgetForm.ts"
import { providerName } from "../model/providerName.ts"
import { roleTitle } from "../model/roles.ts"

import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { failureMessage, failureTag } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { type Entry, keyOf } from "../../../lib/records.ts"
import { serviceApp } from "../../platform/model/serviceApp.ts"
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
          ? providerName(value)
          : name === "app" && value
          ? (labels.get(value) ?? appName(value))
          : name === "role" && value
          ? roleTitle(value)
          : (labels.get(value) ?? value) || "All"}
      </span>
    </span>
  )
}

function amount(value: unknown) {
  return typeof value === "number" ? String(value / 1_000_000) : ""
}

/**
 * Editing keeps the server's scope key fixed. Creating a duplicate would replace the existing budget.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BudgetDialog({ initial, close }: { initial?: Entry | undefined; close: () => void }) {
  const { operator, view, rows } = useScreen()
  const list = { ...view, id: "", before: "" }
  const { result: apps } = useQuery(operator.list({ ...list, page: "applications" }))
  const { result: agents } = useQuery(operator.list({ ...list, page: "agents" }))
  const { result: models } = useQuery(operator.list({ ...list, page: "models" }))
  const pending = {
    app: apps._tag === "Initial",
    agent: agents._tag === "Initial",
    model: models._tag === "Initial",
    role: models._tag === "Initial",
    period: false,
    provider: false
  }
  const applications = apps._tag === "Success" ? apps.value.map(serviceApp) : []
  const labels = new Map(applications.map(({ id, name }) => [id, name]))
  if (agents._tag === "Success") { for (const item of agents.value) labels.set(keyOf(item), String(item.name)) }
  const profiles = models._tag === "Success" ? models.value : []
  const roles = profiles.flatMap((row) =>
    Array.isArray(row.roles)
      ? row.roles.flatMap((item) =>
        Predicate.hasProperty(item, "role") && typeof item.role === "string" ? [item.role] : []
      )
      : []
  )
  const { result, submit } = useMutation(operator.command("budget"))
  const [started, setStarted] = useState(false)
  // Editing keeps the scope, so only a new budget can collide with an existing one.
  const schema = useMemo(
    () => budgetForm(initial ? undefined : (row) => rows.some((item) => samePolicy(item, row))),
    [initial, rows]
  )
  const defaultValues: typeof BudgetFormValues.Encoded = {
    app: String(initial?.app ?? (initial ? "" : view.app ?? "")),
    agent: String(initial?.agent ?? ""),
    provider: String(initial?.provider ?? ""),
    role: String(initial?.role ?? ""),
    model: String(initial?.model ?? ""),
    period: String(initial?.period ?? "month"),
    limit: amount(initial?.limit),
    notifyOnly: initial?.notifyOnly === true,
    paused: initial?.paused === true,
    requests: String(initial?.requests ?? ""),
    tokens: String(initial?.tokens ?? ""),
    notifyAt: String(initial?.notifyAt ?? (initial ? "" : "80")),
    perRequest: amount(initial?.perRequest)
  }
  const form = useForm({
    defaultValues,
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) => {
      setStarted(true)
      submit({ row: Schema.decodeSync(schema)(value), key: crypto.randomUUID(), value: "" })
    }
  })
  const failed = started && !result.waiting && result._tag === "Failure"

  useSavedChange(started && !result.waiting && result._tag === "Success", "Budget saved", close)

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !result.waiting) close()
      }}
    >
      <DialogContent className="sm:w-[480px]" showClose={!result.waiting}>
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
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <DialogBody className="grid grid-cols-1 gap-4 text-[13px]">
            {[apps, agents, models].some((result) => result._tag === "Failure") && (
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
                ["agent", "Agent", agents._tag === "Success" ? agents.value.map(keyOf) : []],
                ["provider", "Provider", providers.literals],
                ["model", "Model", profiles.flatMap((row) => typeof row.model === "string" ? [row.model] : [])]
              ] as const).map(([name, label, options]) => (
                <form.Field key={name} name={name}>
                  {(field) => (
                    <Field className="min-w-0" invalid={!!fieldError(field.state.meta)}>
                      <FieldLabel>{label}</FieldLabel>
                      <Select<string>
                        disabled={!!initial || pending[name]}
                        value={field.state.value}
                        onValueChange={(v) => {
                          if (v !== null) field.handleChange(v)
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
                      {fieldError(field.state.meta) && <FieldError>{fieldError(field.state.meta)}</FieldError>}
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
                    {fieldError(field.state.meta) && <FieldError>{fieldError(field.state.meta)}</FieldError>}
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
                    {fieldError(field.state.meta) && <FieldError>{fieldError(field.state.meta)}</FieldError>}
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
                        {fieldError(field.state.meta) && <FieldError>{fieldError(field.state.meta)}</FieldError>}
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
                      {fieldError(field.state.meta) && <FieldError>{fieldError(field.state.meta)}</FieldError>}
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
            {failed && (
              <p role="alert" className="text-danger">
                {failureMessage(result) ?? "Couldn’t save the budget. Check your connection and try again."}
                {failureTag(result) === "Conflict" && (
                  <Button
                    type="button"
                    className="ml-2"
                    size="sm"
                    variant="ghost"
                    onClick={() => operator.list(view).invalidate()}
                  >
                    Reload budgets
                  </Button>
                )}
              </p>
            )}
          </DialogBody>
          <DialogFooter className="flex-row justify-end border-t border-hairline pt-3 pb-4 max-sm:[&_button]:h-9">
            <DialogClose size="md" disabled={result.waiting}>Cancel</DialogClose>
            <Button type="submit" loading={result.waiting} disabled={result.waiting}>Save budget</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
