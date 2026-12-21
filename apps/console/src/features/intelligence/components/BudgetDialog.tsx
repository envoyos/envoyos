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
import { ChevronRightIcon, WalletIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@envoyos/ui/select"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Switch } from "@envoyos/ui/switch"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { useState } from "react"
import { providerName } from "../model/providerName.ts"
import { roleTitle } from "../model/roles.ts"

import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { type Entry, keyOf } from "../../../lib/records.ts"
import { serviceApp } from "../../platform/model/serviceApp.ts"
import { dimensions, microdollars, money, samePolicy } from "../model/spend.ts"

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

const optionalMoney = Schema.Union([Schema.Literal(""), money])
const role = Schema.Struct({ role: Schema.String })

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
    Array.isArray(row.roles) ? row.roles.filter(Schema.is(role)).map((item) => item.role) : []
  )
  const { result, submit } = useMutation(operator.command("budget"))
  const [started, setStarted] = useState(false)
  const [error, setError] = useState("")
  const form = useForm({
    defaultValues: {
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
    },
    onSubmit: ({ value }) => {
      const row = {
        ...Object.fromEntries(dimensions.filter((key) => value[key]).map((key) => [key, value[key]])),
        period: value.period,
        limit: microdollars(value.limit),
        notifyOnly: value.notifyOnly,
        paused: value.paused,
        ...(value.requests && { requests: Number(value.requests) }),
        ...(value.tokens && { tokens: Number(value.tokens) }),
        ...(value.notifyAt && { notifyAt: Number(value.notifyAt) }),
        ...(value.perRequest && { perRequest: microdollars(value.perRequest) })
      }
      if (!Schema.is(budget)(row)) return setError("Check your limits and scope.")
      if (!initial && rows.some((item) => samePolicy(item, row))) {
        return setError("A budget already exists for this scope and period. Edit it from the table.")
      }
      setError("")
      setStarted(true)
      submit({ row, key: crypto.randomUUID(), value: "" })
    }
  })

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
                    <div className="grid min-w-0 gap-1.5">
                      {label}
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
                    </div>
                  )}
                </form.Field>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <form.Field name="limit" validators={{ onChange: Schema.toStandardSchemaV1(money) }}>
                {(field) => (
                  <label className="grid gap-1.5">
                    Limit (USD)
                    <Input
                      aria-label="Limit (USD)"
                      required
                      inputMode="decimal"
                      placeholder="10.00"
                      value={field.state.value}
                      aria-invalid={!field.state.meta.isValid}
                      onChange={(event) => field.handleChange(event.currentTarget.value)}
                    />
                    {!field.state.meta.isValid && (
                      <span className="text-xs text-danger">Enter $0 to $1,000,000 with up to six decimals.</span>
                    )}
                  </label>
                )}
              </form.Field>
              <form.Field name="notifyAt">
                {(field) => (
                  <label className="grid content-start gap-1.5">
                    Inbox alert (%)
                    <Input
                      type="number"
                      min="1"
                      max="100"
                      placeholder="Off"
                      value={field.state.value}
                      onChange={(event) => field.handleChange(event.currentTarget.value)}
                    />
                  </label>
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
                      <label className="grid min-w-0 gap-1.5">
                        <span className="text-xs">{name === "requests" ? "Requests" : "Tokens"} per period</span>
                        <Input
                          type="number"
                          min="0"
                          max="1000000000000"
                          placeholder="Unlimited"
                          value={field.state.value}
                          onChange={(event) => field.handleChange(event.currentTarget.value)}
                        />
                      </label>
                    )}
                  </form.Field>
                ))}
                <form.Field name="perRequest" validators={{ onChange: Schema.toStandardSchemaV1(optionalMoney) }}>
                  {(field) => (
                    <label className="col-span-full grid min-w-0 gap-1.5 sm:col-span-1">
                      <span className="text-xs">Per request (USD)</span>
                      <Input
                        inputMode="decimal"
                        placeholder="Unlimited"
                        aria-invalid={!field.state.meta.isValid}
                        value={field.state.value}
                        onChange={(event) => field.handleChange(event.currentTarget.value)}
                      />
                      {!field.state.meta.isValid && (
                        <span className="text-xs text-danger">Enter a valid dollar amount.</span>
                      )}
                    </label>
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
            {error && <p role="alert" className="text-danger">{error}</p>}
            {started && result._tag === "Failure" && (
              <p role="alert" className="text-danger">Couldn’t save the budget. Check your access and try again.</p>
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
