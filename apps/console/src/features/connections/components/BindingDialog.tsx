/**
 * Only discovered targets can receive grants. An edit uses the last observed revision.
 * @stability unstable
 * @since 0.0.1
 */
import type { Requirement } from "@envoyos/protocol/Integrations"
import { bind, bindingPolicy } from "@envoyos/protocol/Integrations"
import { AppMark } from "@envoyos/react-host/AppLabel"
import { useMutation, useQuery } from "@envoyos/react/Requests"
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
import { CodeXmlIcon, GlobeIcon, SearchIcon, ServerIcon, ShieldCheckIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Schema } from "effect"
import { useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { type Entry, humanize } from "../../../lib/records.ts"
import { serviceApp } from "../../platform/model/serviceApp.ts"
import { AccountMark } from "./AccountMark.tsx"
import { BindingLimits, readLimits } from "./BindingLimits.tsx"

const permissions = Schema.Array(Schema.String)

const targets = Schema.Struct({
  targets: Schema.Array(Schema.Struct({
    id: Schema.String,
    label: Schema.String,
    allowedOperations: Schema.optionalKey(permissions)
  })),
  next: Schema.NullOr(Schema.String)
})

function Target(
  { account, kind, value, change }: {
    account: string
    kind: string
    value: string
    change: (id: string, allowed?: ReadonlyArray<string>) => void
  }
) {
  const { operator } = useScreen()
  const { submit, result } = useMutation(operator.command("discoverTargets"))
  const [options, setOptions] = useState<
    Array<{ id: string; name: string; allowedOperations?: ReadonlyArray<string> }>
  >([])
  const [cursor, setCursor] = useState<string | null>()
  const [started, setStarted] = useState(false)

  useSavedChange(started && result._tag === "Success" && !result.waiting, undefined, () => {
    if (result._tag === "Success" && Schema.is(targets)(result.value)) {
      const rows = result.value.targets.map(({ label, ...item }) => ({ ...item, name: label }))
      const selected = rows.find((item) => item.id === value)
      if (selected) change(selected.id, selected.allowedOperations)
      const choices = [...new Map([...options, ...rows].map((item) => [item.id, item])).values()]
      setOptions(choices)
      setCursor(result.value.next)
    }
    setStarted(false)
  })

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
            loading={result.waiting}
            disabled={!account || !kind || result.waiting}
            onClick={() => {
              setStarted(true)
              submit({ row: { id: account, kind, cursor }, key: crypto.randomUUID(), value: "" })
            }}
          >
            <SearchIcon />
            {cursor ? "More" : "Discover"}
          </Button>
        )}
      </div>
      {started && result._tag === "Failure" && (
        <p role="alert" className="text-danger">
          {failureMessage(result) ?? "Could not discover targets. Check account access."}
        </p>
      )}
      {cursor === null && !options.length && <p className="text-fg-muted">No accessible targets found.</p>}
    </div>
  )
}

/** @internal */
export function BindingDialog(
  { current, close, request, initialAccount }: {
    initialAccount?: string
    request?: { rows: ReadonlyArray<Entry>; app: string; id: string; requirement: typeof Requirement.Type }
    current?: Entry | undefined
    close: (saved?: boolean) => void
  }
) {
  const { operator, view } = useScreen()
  const list = { ...view, id: "", before: "" }
  const { result: apps, refresh: refreshApps } = useQuery(operator.list({ ...list, page: "applications" }))
  const { result: accounts, refresh: refreshAccounts } = useQuery(operator.list({ ...list, page: "accounts" }))
  const { result: catalog, refresh: refreshCatalog } = useQuery(operator.list({ ...list, page: "integrations" }))
  const { submit, result } = useMutation(operator.command("assignBinding"))
  const [app, setApp] = useState(String(request?.app ?? current?.app ?? ""))
  const stage = String(
    current?.environment ?? (accounts._tag === "Success" ? accounts.value[0]?.environment ?? "" : "")
  )
  const [account, setAccount] = useState(String(initialAccount ?? current?.connection ?? ""))
  const [kind, setKind] = useState(
    String(request?.requirement.kind ?? current?.kind ?? (initialAccount ? "server" : ""))
  )
  const [target, setTarget] = useState(initialAccount ? "" : String(current?.target ?? ""))
  const [allowed, setAllowed] = useState<ReadonlyArray<string> | undefined>(
    !initialAccount && Schema.is(permissions)(current?.allowedOperations) ? current.allowedOperations : undefined
  )
  const [operations, setOperations] = useState<Array<string>>(
    !initialAccount && Array.isArray(current?.operations) ? current.operations.map(String) : []
  )
  const [error, setError] = useState("")
  const choices = apps._tag === "Success" ?
    apps.value.map(serviceApp).filter(({ installation }) =>
      !installation ||
      installation.status === "active" && installation.healthy && installation.grants.includes("connections.execute")
    ) :
    []
  const active = accounts._tag === "Success"
    ? accounts.value.filter((item) =>
      item.state === "active" && (!request || item.provider === request.requirement.provider)
    )
    : []
  const provider = active.find((item) => item.id === account)?.provider
  const available = catalog._tag === "Success" ? catalog.value.filter((item) => item.provider === provider) : []
  const kinds = [...new Set(available.map((item) => String(item.target)))]
  const needed = request?.requirement
  const matching = available.filter((item) =>
    item.target === kind &&
    (!needed || needed.operations.includes(String(item.name)) || needed.optionalOperations?.includes(String(item.name)))
  )
  const insufficient = needed?.operations.some((name) => allowed && !allowed.includes(name))
  const grantable = allowed ? matching.filter((item) => allowed.includes(String(item.name))) : matching
  const sources = [apps, accounts, catalog]
  const pending = sources.some((source) => source._tag === "Initial")
  const unavailable = sources.some((source) => source._tag === "Failure")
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
  const policy = Schema.is(bindingPolicy)(current?.policy) ? current.policy : undefined
  const destinations = operations.some((name) =>
    ["google.gmail.messages.send", "google.gmail.drafts.create", "resend.emails.send"].includes(name)
  )

  useSavedChange(result._tag === "Success" && !result.waiting, "Access saved", () => close(true))

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !result.waiting) close()
      }}
    >
      <DialogContent className="sm:w-[580px]" showClose={!result.waiting}>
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
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            if (result.waiting || pending || blocked) return

            const form = new FormData(event.currentTarget)
            const policy = readLimits(form)
            if (!policy) return setError("Choose a valid expiration date and local time.")

            const slot = needed ? needed.slot + (needed.multiple ? "." + account : "") : String(form.get("slot"))
            const prior = request?.rows.find((row) => row.slot === slot && row.environment === stage) ?? current
            const row = {
              app,
              environment: stage,
              connection: account,
              kind,
              target,
              slot,
              ...(request && { setup: request.id }),
              operations,
              ...(prior && { revision: prior.revision }),
              ...(Object.keys(policy).length && { policy })
            }
            if (!Schema.is(bind)(row)) return setError("Check the slot, permissions and recipient addresses.")
            if (row.policy?.expiresAt && row.policy.expiresAt <= Date.now()) {
              return setError("Choose a future expiration.")
            }
            setError("")
            submit({ row, key: crypto.randomUUID(), value: "" })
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
                      if (apps._tag === "Failure") refreshApps()
                      if (accounts._tag === "Failure") refreshAccounts()
                      if (catalog._tag === "Failure") refreshCatalog()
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
                loading={apps._tag === "Initial"}
                options={choices.map((item) => ({ ...item, icon: <AppMark app={item.slug} /> }))}
                value={app}
                change={setApp}
                disabled={!!current || !!request}
              />
              <Choice
                label="Account"
                loading={accounts._tag === "Initial"}
                options={active.map((item) => ({
                  id: String(item.id),
                  name: String(item.label),
                  icon: <AccountMark provider={String(item.provider)} />
                }))}
                value={account}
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
              <label className="grid gap-1.5">
                Slot<Input
                  name="slot"
                  placeholder="research"
                  defaultValue={String(needed?.slot ?? current?.slot ?? "")}
                  readOnly={!!current || !!request}
                  required
                />
              </label>
            </div>
            {account && (
              <div className="grid gap-3 border-t border-hairline pt-4 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
                <Choice
                  label="Target type"
                  loading={catalog._tag === "Initial" || accounts._tag === "Initial"}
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
                {grantable.map((item) => {
                  const name = String(item.name)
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
                      <span className="flex-1 wrap-anywhere">{String(item.description ?? name)}</span>
                      <span className="text-fg-muted">
                        {item.approval ? "Approval required" : humanize(String(item.risk))}
                      </span>
                    </label>
                  )
                })}
              </fieldset>
            )}
            {insufficient && (
              <p role="alert" className="text-danger">Reconnect this account to grant the required operations.</p>
            )}
            <BindingLimits policy={policy} destinations={destinations} />
            {error && <p role="alert" className="text-danger">{error}</p>}
            {result._tag === "Failure" && (
              <p role="alert" className="text-danger">
                {failureMessage(result) ??
                  "Check the selected account and target. Refresh if this grant changed."}
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <DialogClose disabled={result.waiting}>Cancel</DialogClose>
            <Button
              type="submit"
              loading={result.waiting}
              disabled={insufficient || result.waiting || pending || !!blocked || !app || !target ||
                !operations.length || !provider}
            >
              Save access
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
