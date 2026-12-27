/**
 * Give an app access to an account, or change what it has.
 * @stability unstable
 * @since 0.0.1
 */
import type { Requirement } from "@envoyos/protocol/Integrations"
import { AppMark } from "@envoyos/react-host/AppLabel"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Alert } from "@envoyos/ui/alert"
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
import { Field, FieldError } from "@envoyos/ui/field"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"
import { useForm } from "@tanstack/react-form"
import { Exit, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { providerLabel } from "../../../lib/providers.ts"
import { accountsAtom } from "../atoms/accounts.ts"
import { serviceAppsAtom } from "../atoms/apps.ts"
import { assignBinding, bindingsAtom } from "../atoms/bindings.ts"
import { operationsAtom } from "../atoms/tools.ts"
import {
  type AccessAsk,
  accessLabels,
  type AccessLevel,
  accessLevels,
  asksFor,
  levelOf,
  slotOf,
  targetName
} from "../model/access.ts"
import type { Binding } from "../model/binding.ts"
import { bindingFields, bindingForm, type BindingFormValues, listText } from "../model/bindingForm.ts"
import { type AccessField, AccessOptions } from "./AccessOptions.tsx"
import { AccountMark } from "./AccountMark.tsx"
import { TargetSelect } from "./TargetSelect.tsx"

/**
 * An app's request for an account, from its setup link.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface AccessRequest {
  readonly app: string
  readonly id: string
  readonly requirement: typeof Requirement.Type
}

/**
 * Choose an account, an app and whether it may change things. `current` edits a grant or turns it back on. A `request`
 * fixes the app and answers its setup link. `account` starts with an account chosen.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BindingDialog({ current, request, account, close }: {
  current?: Binding | undefined
  request?: AccessRequest
  account?: string | undefined
  close: (saved?: boolean) => void
}) {
  const { notify } = useScreen()
  const apps = useAtomValue(serviceAppsAtom)
  const accounts = useAtomValue(accountsAtom)
  const bindings = useAtomValue(bindingsAtom)
  const catalog = useAtomValue(operationsAtom)
  const refreshes = [
    useAtomRefresh(serviceAppsAtom),
    useAtomRefresh(accountsAtom),
    useAtomRefresh(bindingsAtom),
    useAtomRefresh(operationsAtom)
  ]
  const write = useWrite(assignBinding)
  // What the chosen target permits, once the owner picks one in this dialog.
  const [allowed, setAllowed] = useState<ReadonlyArray<string>>()

  const loaded = AsyncResult.all([apps, accounts, bindings, catalog])
  const failed = AsyncResult.isFailure(loaded)
  const [appRows, accountRows, grants, operations] = AsyncResult.isSuccess(loaded)
    ? loaded.value
    : [[], [], [], []] as const
  const usable = accountRows.filter((item) =>
    item.state === "active" && (!request || item.provider === request.requirement.provider)
  )
  const policy = current?.policy
  const defaultValues: BindingFormValues = {
    connection: account ?? current?.connection ?? "",
    app: request?.app ?? current?.app ?? "",
    slot: request?.requirement.slot ?? current?.slot ?? "",
    kind: request?.requirement.kind ?? current?.kind ?? "",
    target: current?.target ?? "",
    operations: current?.operations.length ? current.operations : request?.requirement.operations ?? [],
    daily: policy?.dailyCalls ?? null,
    inputFields: listText(policy?.inputFields),
    outputFields: listText(policy?.outputFields),
    destinations: listText(policy?.destinations),
    expiresAt: policy?.expiresAt === undefined ? "" : String(policy.expiresAt)
  }

  const asksOf = (connection: string, kind = "") => {
    const provider = accountRows.find((item) => item.id === connection)?.provider
    return provider ? asksFor(appRows, provider, operations, kind) : []
  }
  const askOfValues = (values: BindingFormValues) =>
    asksOf(values.connection, values.kind).find((ask) =>
      ask.app.id === values.app &&
      (!ask.fixed || ask.slot === values.slot || slotOf(ask, values.connection) === values.slot)
    )

  const form = useForm({
    defaultValues,
    validators: { onChange: Schema.toStandardSchemaV1(bindingFields(Date.now())) },
    onSubmit: ({ value }) => {
      const ask = askOfValues(value)
      const environment = accountRows.find((item) => item.id === value.connection)?.environment
      if (!ask || !environment || write.pending) return

      const slot = ask.fixed ? slotOf(ask, value.connection) : value.slot
      const prior = grants.find((row) => row.app === value.app && row.slot === slot)
      const context = { environment, setup: request?.id, revision: prior?.revision }

      return write.submit(Schema.decodeSync(bindingForm(context, Date.now()))({ ...value, slot })).then((exit) => {
        if (Exit.isFailure(exit)) return

        notify("Access saved")
        close(true)
      })
    }
  })

  const field: AccessField = (name, render) => (
    <form.Field name={name}>
      {(item) =>
        render({
          value: item.state.value as never,
          error: fieldError(item.state.meta),
          change: (value) => item.handleChange(value as never),
          blur: item.handleBlur
        })}
    </form.Field>
  )

  function chooseAsk(ask: AccessAsk | undefined) {
    const levels = ask ? accessLevels(ask, operations) : {}
    // A field the dialog fills by itself must not show its error before the owner tries to save.
    const quiet = { dontUpdateMeta: true }
    setAllowed(undefined)
    form.setFieldValue("app", ask?.app.id ?? (current || request ? form.state.values.app : ""), quiet)
    form.setFieldValue("slot", ask?.slot ?? form.state.values.slot, quiet)
    form.setFieldValue("kind", ask?.kind ?? "", quiet)
    form.setFieldValue("target", "", quiet)
    form.setFieldValue("operations", levels.read ?? levels.change ?? [], quiet)
  }

  function chooseAccount(connection: string) {
    const asks = asksOf(connection)
    const kept = asks.find((ask) => ask.app.id === form.state.values.app)
    form.setFieldValue("connection", connection)
    chooseAsk(kept ?? (asks.length === 1 ? asks[0] : undefined))
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !write.pending) close()
      }}
    >
      <DialogContent className="sm:w-[480px]" showClose={!write.pending}>
        <DialogHeader>
          <DialogTitle>
            {current?.active ? "Change access" : current ? "Turn access back on" : "Give an app access"}
          </DialogTitle>
          {request && <DialogDescription>{request.requirement.purpose}</DialogDescription>}
        </DialogHeader>
        <form
          noValidate
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <form.Subscribe selector={(state) => state.values}>
            {(values) => {
              const ask = askOfValues(values)
              const asks = asksOf(values.connection)
              const chosen = accountRows.find((item) => item.id === values.connection)
              const levels = ask ? accessLevels(ask, operations, allowed) : {}
              const level = levelOf(levels, values.operations)
              const short = ask?.required.some((name) => allowed && !allowed.includes(name))
              const twice = (id: string) => asks.filter((item) => item.app.id === id).length > 1

              return (
                <DialogBody className="grid grid-cols-1 gap-4 text-[13px]">
                  {failed && (
                    <Alert
                      tone="danger"
                      announce
                      action={
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            for (const refresh of refreshes) refresh()
                          }}
                        >
                          Try again
                        </Button>
                      }
                    >
                      Couldn’t load your apps and accounts.
                    </Alert>
                  )}
                  <form.Field name="connection">
                    {(field) => (
                      <Choice
                        label="Account"
                        loading={!failed && !AsyncResult.isSuccess(loaded)}
                        options={usable.map((item) => ({
                          id: item.id,
                          name: item.label,
                          icon: <AccountMark provider={item.provider} />
                        }))}
                        value={values.connection}
                        error={fieldError(field.state.meta) ??
                          (AsyncResult.isSuccess(loaded) && !usable.length ? "Connect an account first." : undefined)}
                        change={chooseAccount}
                      />
                    )}
                  </form.Field>
                  {chosen && (
                    <form.Field name="app">
                      {(field) => (
                        <Choice
                          label="App"
                          disabled={!!current || !!request}
                          options={asks.map((item) => ({
                            id: item.id,
                            name: item.app.name + (twice(item.app.id) ? ", " + item.slot : ""),
                            icon: <AppMark app={item.app.slug} />
                          }))}
                          value={ask?.id ?? ""}
                          error={fieldError(field.state.meta) ?? (!asks.length
                            ? "None of your apps can use " + providerLabel("account", chosen.provider) + " yet."
                            : (current || request) && !ask
                            ? "This app no longer asks for this account."
                            : undefined)}
                          change={(id) => chooseAsk(asks.find((item) => item.id === id))}
                        />
                      )}
                    </form.Field>
                  )}
                  {ask && (
                    <>
                      <form.Field name="target">
                        {(field) => (
                          <Field className="grid min-w-0 gap-1.5" invalid={!!fieldError(field.state.meta)}>
                            {ask.kind !== "account" && <span>{targetName(ask.kind)}</span>}
                            <TargetSelect
                              key={values.connection + ask.kind}
                              account={values.connection}
                              kind={ask.kind}
                              value={values.target}
                              current={current?.targetLabel ?? undefined}
                              invalid={!!fieldError(field.state.meta)}
                              settle={(target) => {
                                if (!field.state.value) field.handleChange(target.id)
                                setAllowed(target.allowedOperations)
                              }}
                              change={(target) => {
                                const next = accessLevels(ask, operations, target.allowedOperations)
                                field.handleChange(target.id)
                                setAllowed(target.allowedOperations)
                                form.setFieldValue(
                                  "operations",
                                  (level && next[level]) ?? next.read ?? next.change ?? []
                                )
                              }}
                            />
                            {fieldError(field.state.meta) && (
                              <FieldError role="alert">
                                {"Choose a " + targetName(ask.kind).toLowerCase() + "."}
                              </FieldError>
                            )}
                          </Field>
                        )}
                      </form.Field>
                      <form.Field name="operations">
                        {(field) => (
                          <div className="grid gap-1.5">
                            <span id="access-level">What it can do</span>
                            <SegmentedControl
                              block
                              aria-labelledby="access-level"
                              value={level ?? ""}
                              onValueChange={(next) =>
                                field.handleChange(levels[next as AccessLevel] ?? field.state.value)}
                            >
                              {(["read", "change"] as const).map((name) => (
                                <SegmentedControlItem key={name} value={name} disabled={!levels[name]}>
                                  {accessLabels[name]}
                                </SegmentedControlItem>
                              ))}
                            </SegmentedControl>
                            {fieldError(field.state.meta) && (
                              <p role="alert" className="text-xs font-medium text-danger-fg">
                                {fieldError(field.state.meta)}
                              </p>
                            )}
                          </div>
                        )}
                      </form.Field>
                      {short && (
                        <Alert tone="warning" announce>
                          This sign-in doesn’t allow everything the app needs. Reconnect the account and allow it.
                        </Alert>
                      )}
                      <AccessOptions
                        ask={ask}
                        allowed={allowed}
                        operations={operations}
                        policy={policy}
                        values={values}
                        locked={!!current || !!request}
                        changeKind={(kind) =>
                          chooseAsk(asksOf(values.connection, kind).find((item) => item.id === ask.id))}
                        field={field}
                      />
                    </>
                  )}
                  {write.message() && <p role="alert" className="text-danger-fg">{write.message()}</p>}
                </DialogBody>
              )
            }}
          </form.Subscribe>
          <DialogFooter>
            <DialogClose size="md" disabled={write.pending}>Cancel</DialogClose>
            <Button type="submit" loading={write.pending} disabled={write.pending || !AsyncResult.isSuccess(loaded)}>
              {current?.active ? "Save" : current ? "Turn on" : "Give access"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
