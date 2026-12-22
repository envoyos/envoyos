/**
 * Only discovered targets can receive grants. An edit uses the last observed revision.
 * @stability unstable
 * @since 0.0.1
 */
import type { Requirement } from "@envoyos/protocol/Integrations"
import { AppMark } from "@envoyos/react-host/AppLabel"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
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
import { CodeXmlIcon, GlobeIcon, SearchIcon, ServerIcon, ShieldCheckIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { useForm } from "@tanstack/react-form"
import { Exit, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { humanize } from "../../../lib/humanize.ts"
import { accountsAtom } from "../atoms/accounts.ts"
import { canUseAccounts, serviceAppsAtom } from "../atoms/apps.ts"
import { assignBinding, discoverTargets } from "../atoms/bindings.ts"
import { operationsAtom } from "../atoms/tools.ts"
import type { Binding } from "../model/binding.ts"
import {
  bindingFields,
  bindingForm,
  type BindingFormValues,
  type BindingSelection,
  listText
} from "../model/bindingForm.ts"
import { AccountMark } from "./AccountMark.tsx"
import { BindingLimits } from "./BindingLimits.tsx"

function Target(
  { account, kind, value, change }: {
    account: string
    kind: string
    value: string
    change: (id: string, allowed?: ReadonlyArray<string>) => void
  }
) {
  const discover = useWrite(discoverTargets(account))

  const [options, setOptions] = useState<
    Array<{ id: string; name: string; allowedOperations?: ReadonlyArray<string> }>
  >([])
  const [cursor, setCursor] = useState<string | null>()

  function more() {
    void discover.submit({ kind, ...cursor && { cursor } }).then((exit) => {
      if (Exit.isFailure(exit)) return

      const rows = exit.value.targets.map(({ label, ...item }) => ({ ...item, name: label }))
      const selected = rows.find((item) => item.id === value)
      if (selected) change(selected.id, selected.allowedOperations)
      setOptions((previous) => [...new Map([...previous, ...rows].map((item) => [item.id, item])).values()])
      setCursor(exit.value.next)
    })
  }

  return (
    <div className="grid gap-1.5">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Choice
            label="Target"
            options={value && !options.some((item) => item.id === value) ? [value, ...options] : options}
            value={value}
            change={(id) => change(id, options.find((item) => item.id === id)?.allowedOperations)}
          />
        </div>
        {cursor !== null && (
          <Button
            type="button"
            variant="secondary"
            className="h-8"
            loading={discover.pending}
            disabled={!account || !kind || discover.pending}
            onClick={more}
          >
            <SearchIcon />
            {cursor ? "More" : "Discover"}
          </Button>
        )}
      </div>
      {AsyncResult.isFailure(discover.result) && (
        <p role="alert" className="text-danger">
          {failureMessage(discover.result) ?? "Could not discover targets. Check account access."}
        </p>
      )}
      {cursor === null && !options.length && <p className="text-fg-muted">No accessible targets found.</p>}
    </div>
  )
}

/**
 * Grant an app access to one account target, or edit the grant `current`. A `request` is an app's setup ticket: it
 * fixes the app, slot and provider, and `rows` are the app's grants, so a slot keeps its revision.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BindingDialog(
  { current, close, request, initialAccount }: {
    initialAccount?: string
    request?: {
      rows: ReadonlyArray<Binding>
      app: string
      id: string
      requirement: typeof Requirement.Type
    }
    current?: Binding | undefined
    close: (saved?: boolean) => void
  }
) {
  const { notify } = useScreen()
  const apps = useAtomValue(serviceAppsAtom)
  const refreshApps = useAtomRefresh(serviceAppsAtom)
  const accounts = useAtomValue(accountsAtom)
  const refreshAccounts = useAtomRefresh(accountsAtom)
  const catalog = useAtomValue(operationsAtom)
  const refreshCatalog = useAtomRefresh(operationsAtom)
  const write = useWrite(assignBinding)
  const [app, setApp] = useState(request?.app ?? current?.app ?? "")
  const [account, setAccount] = useState(initialAccount ?? current?.connection ?? "")
  const [kind, setKind] = useState(request?.requirement.kind ?? current?.kind ?? (initialAccount ? "server" : ""))
  const [target, setTarget] = useState(initialAccount ? "" : current?.target ?? "")
  const [allowed, setAllowed] = useState<ReadonlyArray<string> | undefined>(
    initialAccount ? undefined : current?.allowedOperations
  )
  const [operations, setOperations] = useState<ReadonlyArray<string>>(
    initialAccount ? [] : current?.operations ?? []
  )
  // Selections live outside the form, so their errors show once the owner tries to save.
  const [attempted, attempt] = useState(false)

  const choices = AsyncResult.isSuccess(apps) ? apps.value.filter(canUseAccounts) : []
  const active = AsyncResult.isSuccess(accounts)
    ? accounts.value.filter((item) =>
      item.state === "active" && (!request || item.provider === request.requirement.provider)
    )
    : []
  const chosen = active.find((item) => item.id === account)
  const provider = chosen?.provider
  // The environment is the deployment's, which every account row carries.
  const stage = current?.environment ?? chosen?.environment ?? active[0]?.environment
  const available = AsyncResult.isSuccess(catalog) ? catalog.value.filter((item) => item.provider === provider) : []
  const kinds = [...new Set(available.map((item) => item.target))]
  const needed = request?.requirement
  const matching = available.filter((item) =>
    item.target === kind &&
    (!needed || needed.operations.includes(item.name) || needed.optionalOperations?.includes(item.name))
  )
  const insufficient = needed?.operations.some((name) => allowed && !allowed.includes(name))
  const grantable = allowed ? matching.filter((item) => allowed.includes(item.name)) : matching
  const sources: ReadonlyArray<AsyncResult.AsyncResult<unknown, unknown>> = [apps, accounts, catalog]
  const pending = sources.some((source) => AsyncResult.isInitial(source))
  const unavailable = sources.some((source) => AsyncResult.isFailure(source))
  const blocked = unavailable ?
    "Couldn’t load apps, accounts or operations. Try again."
    : pending ?
    undefined
    : !choices.length ?
    "Activate an app with permission to use connected accounts."
    : !active.length ?
    "Connect an account before granting access."
    : app && !choices.some((item) => item.id === app) ?
    "This app no longer has permission to use connected accounts."
    : account && !provider ?
    "This account is no longer active. Choose another account."
    : provider && !available.length ?
    "This account has no available operations."
    : undefined
  const policy = current?.policy
  const destinations = operations.some((name) =>
    ["google.gmail.messages.send", "google.gmail.drafts.create", "resend.emails.send"].includes(name)
  )

  function selection(slot: string): BindingSelection | undefined {
    if (!stage) return undefined

    const prior = request?.rows.find((row) => row.slot === slot && row.environment === stage) ?? current

    return {
      app,
      environment: stage,
      connection: account,
      kind,
      target,
      operations,
      setup: request?.id,
      revision: prior?.revision
    }
  }

  // A setup ticket fixes the slot; a slot that takes several accounts gets one per account.
  const slotOf = (typed: string) => needed ? needed.slot + (needed.multiple ? "." + account : "") : typed
  const form = useForm({
    defaultValues: {
      slot: needed?.slot ?? current?.slot ?? "",
      daily: policy?.dailyCalls === undefined ? "" : String(policy.dailyCalls),
      inputFields: listText(policy?.inputFields),
      outputFields: listText(policy?.outputFields),
      destinations: listText(policy?.destinations),
      expiresAt: policy?.expiresAt === undefined ? "" : String(policy.expiresAt)
    } satisfies BindingFormValues,
    validators: { onChange: Schema.toStandardSchemaV1(bindingFields(Date.now())) },
    onSubmit: ({ value }) => {
      const values = { ...value, slot: slotOf(value.slot) }
      const chosen = selection(values.slot)
      if (write.pending || pending || blocked || !chosen || !app || !target || !operations.length) return

      return write.submit(Schema.decodeSync(bindingForm(chosen, Date.now()))(values)).then((exit) => {
        if (Exit.isFailure(exit)) return

        notify("Access saved")
        close(true)
      })
    }
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !write.pending) close()
      }}
    >
      <DialogContent className="sm:w-[580px]" showClose={!write.pending}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheckIcon size={17} className="text-icon" />
            {current ? "Edit app access" : "Grant app access"}
          </DialogTitle>
          <DialogDescription>
            {needed?.purpose ?? "Allow only the operations this app needs. Direct network access is separate."}
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            attempt(true)
            void form.handleSubmit()
          }}
        >
          <DialogBody className="grid grid-cols-1 gap-4 text-[13px]">
            {blocked && (
              <div
                role={unavailable ? "alert" : "status"}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-field p-3 text-xs"
              >
                {blocked}
                {unavailable && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      if (AsyncResult.isFailure(apps)) refreshApps()
                      if (AsyncResult.isFailure(accounts)) refreshAccounts()
                      if (AsyncResult.isFailure(catalog)) refreshCatalog()
                    }}
                  >
                    Retry
                  </Button>
                )}
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <Choice
                label="Application"
                loading={AsyncResult.isInitial(apps)}
                options={choices.map((item) => ({ ...item, icon: <AppMark app={item.slug} /> }))}
                value={app}
                change={setApp}
                disabled={!!current || !!request}
                error={attempted && !app ? "Choose an application." : undefined}
              />
              <Choice
                label="Account"
                loading={AsyncResult.isInitial(accounts)}
                options={active.map((item) => ({
                  id: item.id,
                  name: item.label,
                  icon: <AccountMark provider={item.provider} />
                }))}
                value={account}
                error={attempted && !account ? "Choose an account." : undefined}
                change={(id) => {
                  setAccount(id)
                  setKind(needed?.kind ?? "")
                  setTarget("")
                  setAllowed(undefined)
                  setOperations([])
                }}
              />
              <div className="grid gap-1.5">
                <span>Environment</span>
                <span className="flex h-8 items-center gap-2 text-fg-muted">
                  {stage === "production"
                    ? <GlobeIcon size={16} />
                    : stage === "development"
                    ? <CodeXmlIcon size={16} />
                    : <ServerIcon size={16} />}
                  {stage ? humanize(stage) : "Loading…"}
                </span>
              </div>
              <form.Field name="slot">
                {(field) => (
                  <Field invalid={!!fieldError(field.state.meta)}>
                    <FieldLabel>Slot</FieldLabel>
                    <Input
                      placeholder="e.g. research"
                      value={field.state.value}
                      readOnly={!!current || !!request}
                      onBlur={field.handleBlur}
                      onChange={(event) => field.handleChange(event.currentTarget.value)}
                    />
                    {fieldError(field.state.meta) && (
                      <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>
                    )}
                  </Field>
                )}
              </form.Field>
            </div>
            {account && (
              <div className="grid gap-3 border-t border-hairline pt-4 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
                <Choice
                  label="Target type"
                  loading={AsyncResult.isInitial(catalog) || AsyncResult.isInitial(accounts)}
                  options={kinds}
                  disabled={!!needed}
                  value={kind}
                  change={(value) => {
                    setKind(value)
                    setTarget("")
                    setAllowed(undefined)
                    setOperations([])
                  }}
                />
                <Target
                  key={JSON.stringify([account, kind])}
                  account={account}
                  kind={kind}
                  value={target}
                  change={(id, names) => {
                    setTarget(id)
                    setAllowed(names)
                    if (id !== target) setOperations([...(needed?.operations ?? [])])
                    else if (names) setOperations((previous) => previous.filter((name) => names.includes(name)))
                  }}
                />
                {attempted && !target && (
                  <p role="alert" className="text-xs font-medium text-danger-fg sm:col-span-2">Choose a target.</p>
                )}
              </div>
            )}
            {target && (
              <fieldset className="grid min-w-0 gap-1 rounded-lg border border-hairline p-2">
                <legend className="px-1.5 text-xs font-medium text-fg-muted">Operations</legend>
                {provider === "google" && grantable.length < matching.length &&
                  (
                    <p className="text-xs text-fg-muted">
                      {kind === "file"
                        ? "Google limits edits to files this app opened or created. To refresh permissions, choose Discover, then More until you see the file."
                        : "Google account permissions limit the operations available for this target."}
                    </p>
                  )}
                {pending && !grantable.length && (
                  <div role="status" className="grid gap-2">
                    <span className="sr-only">Loading operations</span>
                    {operations.map((operation) => <SkeletonBox key={operation} width="75%" height={16} />)}
                  </div>
                )}
                {attempted && !operations.length && (
                  <p role="alert" className="px-1.5 text-xs font-medium text-danger-fg">
                    Choose at least one operation.
                  </p>
                )}
                {grantable.map((item) => {
                  const name = item.name

                  return (
                    <label
                      key={name}
                      className="flex cursor-pointer items-center gap-2 rounded-md p-2 text-xs hover:bg-hover"
                    >
                      <Checkbox
                        disabled={!!needed?.operations.includes(name)}
                        checked={operations.includes(name)}
                        onCheckedChange={(checked) =>
                          setOperations(checked ? [...operations, name] : operations.filter((value) => value !== name))}
                      />
                      <span className="flex-1 wrap-anywhere">{item.description || name}</span>
                      <span className="text-fg-muted">
                        {item.approval ? "Approval required" : humanize(item.risk)}
                      </span>
                    </label>
                  )
                })}
              </fieldset>
            )}
            {insufficient && (
              <p role="alert" className="text-danger">Reconnect this account to grant the required operations.</p>
            )}
            <form.Field name="expiresAt">
              {(expiry) => (
                <BindingLimits
                  policy={policy}
                  destinations={destinations}
                  onExpiry={(value) => expiry.handleChange(value)}
                  expiryError={fieldError(expiry.state.meta)}
                  field={(name, render) => (
                    <form.Field name={name}>
                      {(field) =>
                        render({
                          value: field.state.value,
                          error: fieldError(field.state.meta),
                          change: field.handleChange,
                          blur: field.handleBlur
                        })}
                    </form.Field>
                  )}
                />
              )}
            </form.Field>
            {write.result._tag === "Failure" && (
              <p role="alert" className="text-danger">
                {failureMessage(write.result) ??
                  "Check the selected account and target. Refresh if this grant changed."}
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <DialogClose disabled={write.pending}>Cancel</DialogClose>
            <Button
              type="submit"
              loading={write.pending}
              disabled={insufficient || write.pending || !stage || pending || !!blocked}
            >
              Save access
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
