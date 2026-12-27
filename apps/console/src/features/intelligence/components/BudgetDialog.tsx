/**
 * The dialog that sets a spending limit: an amount, how often it starts over, and what it covers.
 * @stability unstable
 * @since 0.0.1
 */
import { Budget } from "@envoyos/protocol/ai/Budgets"
import { AppMark } from "@envoyos/react-host/AppLabel"
import { useAtomRefresh } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { LayoutGridIcon } from "@envoyos/ui/icons"
import { InputAddon, InputGroup, InputGroupInput } from "@envoyos/ui/input"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"
import { useStore } from "@tanstack/react-form"
import { useEffect, useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { useInstalledApps } from "../../../hooks/useInstalledApps.ts"
import { failureTag } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { serviceApp } from "../../platform/model/serviceApp.ts"
import { budgetsAtom } from "../atoms/budgets.ts"
import { useBudgetForm } from "../hooks/useBudgetForm.ts"
import { periodNames } from "../model/budgetListing.tsx"
import { BudgetOptions } from "./BudgetOptions.tsx"

// The number fields under "More options". An error in one of them opens the section, so it is never hidden.
const optional = ["notifyAt", "requests", "tokens", "perRequest"] as const

/**
 * Set a new budget, or change `initial`. What a saved budget covers stays fixed, because the server keys it by that.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BudgetDialog({ initial, name, close }: {
  initial?: typeof Budget.Type | undefined
  /** What `initial` covers, for the title. */
  name?: string
  close: () => void
}) {
  const { applications } = useInstalledApps()
  const reload = useAtomRefresh(budgetsAtom)
  const { form, save } = useBudgetForm({ initial, done: close })

  const [expanded, expand] = useState(
    !!initial && (!!initial.notifyOnly || !!initial.paused || initial.requests !== undefined ||
      initial.tokens !== undefined || initial.perRequest !== undefined)
  )
  const hidden = useStore(
    form.store,
    (state) => optional.some((field) => !!state.fieldMeta[field] && !!fieldError(state.fieldMeta[field]))
  )
  useEffect(() => {
    if (hidden) expand(true)
  }, [hidden])

  const apps = applications._tag === "Success" ? applications.value.map(serviceApp) : []

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !save.pending) close()
      }}
    >
      <DialogContent className="sm:w-[440px]" showClose={!save.pending}>
        <DialogHeader>
          <DialogTitle>{initial ? "Budget for " + name : "New budget"}</DialogTitle>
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
            <div className={initial ? "" : "grid items-start gap-3 sm:grid-cols-2"}>
              <form.Field name="limit">
                {(field) => (
                  <Field className="min-w-0" invalid={!!fieldError(field.state.meta)}>
                    <FieldLabel>Amount</FieldLabel>
                    <InputGroup>
                      <InputAddon>$</InputAddon>
                      <InputGroupInput
                        autoFocus
                        className="tabular-nums"
                        inputMode="decimal"
                        placeholder="20"
                        value={field.state.value}
                        onChange={(event) => field.handleChange(event.currentTarget.value)}
                      />
                      {initial && <InputAddon>each {initial.period}</InputAddon>}
                    </InputGroup>
                    {fieldError(field.state.meta) && (
                      <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>
                    )}
                  </Field>
                )}
              </form.Field>
              {!initial && (
                <form.Field name="period">
                  {(field) => (
                    <Field className="min-w-0" invalid={!!fieldError(field.state.meta)}>
                      <FieldLabel>Repeats</FieldLabel>
                      <SegmentedControl
                        block
                        aria-label="Repeats"
                        value={field.state.value}
                        onValueChange={(value) => field.handleChange(String(value))}
                      >
                        {Budget.fields.period.literals.map((period) => (
                          <SegmentedControlItem key={period} value={period} className="px-2">
                            {periodNames[period]}
                          </SegmentedControlItem>
                        ))}
                      </SegmentedControl>
                      {fieldError(field.state.meta) && (
                        <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>
                      )}
                    </Field>
                  )}
                </form.Field>
              )}
            </div>
            {!initial && (
              <form.Field name="app">
                {(field) => (
                  <Choice
                    label="Covers"
                    loading={applications._tag === "Initial"}
                    value={field.state.value}
                    change={field.handleChange}
                    options={[
                      { id: "", name: "Everything", icon: <LayoutGridIcon size={16} className="shrink-0 text-icon" /> },
                      ...apps.map(({ id, name }) => ({ id, name, icon: <AppMark app={id} /> })),
                      { id: "system", name: "System", icon: <AppMark app="system" /> }
                    ]}
                    error={applications._tag === "Failure"
                      ? "Couldn’t load your apps. The budget can still cover everything."
                      : fieldError(field.state.meta)}
                  />
                )}
              </form.Field>
            )}
            <form.Subscribe selector={(state) => state.values}>
              {({ notifyAt, notifyOnly, paused }) => (
                <p className="text-xs text-fg-muted">
                  {(paused
                    ? "Blocks AI requests until you turn that off."
                    : notifyOnly
                    ? "AI keeps working when it is used up."
                    : "AI requests stop when it is used up.") +
                    (notifyAt.trim() ? " You get a warning at " + notifyAt.trim() + "%." : "")}
                </p>
              )}
            </form.Subscribe>
            <Disclosure label="More options" open={expanded} onOpenChange={expand}>
              <BudgetOptions form={form} fixed={!!initial} />
            </Disclosure>
            {save.message() && (
              <p role="alert" className="text-danger-fg">
                {save.message()}
                {failureTag(save.result) === "Conflict" && (
                  <Button type="button" className="ml-2" size="sm" variant="ghost" onClick={reload}>Reload</Button>
                )}
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <DialogClose size="md" disabled={save.pending}>Cancel</DialogClose>
            <Button type="submit" loading={save.pending} disabled={save.pending}>
              {initial ? "Save" : "Create budget"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
