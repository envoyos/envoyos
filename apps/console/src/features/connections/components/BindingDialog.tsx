/**
 * Only discovered targets can receive grants. An edit uses the last observed revision.
 * @stability unstable
 * @since 0.0.1
 */
import { bind, bindingPolicy, environment } from "@envoyos/protocol/Integrations"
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
import { Input } from "@envoyos/ui/input"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Schema } from "effect"
import { useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { accessFailure } from "../../../lib/accessFailure.ts"
import { type Entry, humanize } from "../../../lib/records.ts"
import { serviceApp } from "../../../lib/serviceApp.ts"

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
            {cursor ? "More" : "Discover"}
          </Button>
        )}
      </div>
      {started && result._tag === "Failure" && (
        <p role="alert" className="text-danger">
          {accessFailure(result) ?? "Could not discover targets. Check account access."}
        </p>
      )}
      {cursor === null && !options.length && <p className="text-fg-muted">No accessible targets found.</p>}
    </div>
  )
}

const lists = [
  ["inputFields", "Input fields"],
  ["outputFields", "Output fields"],
  ["destinations", "Recipient emails"]
] as const

/** @internal */
export function BindingDialog({ current, close }: { current?: Entry; close: () => void }) {
  const { operator, view } = useScreen()
  const list = { ...view, id: "", before: "" }
  const { result: apps, refresh: refreshApps } = useQuery(operator.list({ ...list, page: "applications" }))
  const { result: accounts, refresh: refreshAccounts } = useQuery(operator.list({ ...list, page: "accounts" }))
  const { result: catalog, refresh: refreshCatalog } = useQuery(operator.list({ ...list, page: "integrations" }))
  const { submit, result } = useMutation(operator.command("assignBinding"))
  const [app, setApp] = useState(String(current?.app ?? ""))
  const [stage, setStage] = useState(String(current?.environment ?? "production"))
  const [account, setAccount] = useState(String(current?.connection ?? ""))
  const [kind, setKind] = useState(String(current?.kind ?? ""))
  const [target, setTarget] = useState(String(current?.target ?? ""))
  const [allowed, setAllowed] = useState<ReadonlyArray<string> | undefined>(
    Schema.is(permissions)(current?.allowedOperations) ? current.allowedOperations : undefined
  )
  const [operations, setOperations] = useState<Array<string>>(
    Array.isArray(current?.operations) ? current.operations.map(String) : []
  )
  const [error, setError] = useState("")
  const choices = apps._tag === "Success" ?
    apps.value.map(serviceApp).filter(({ installation }) =>
      !installation ||
      installation.status === "active" && installation.healthy && installation.grants.includes("connections.execute")
    ) :
    []
  const active = accounts._tag === "Success" ? accounts.value.filter((item) => item.state === "active") : []
  const provider = active.find((item) => item.id === account)?.provider
  const available = catalog._tag === "Success" ? catalog.value.filter((item) => item.provider === provider) : []
  const kinds = [...new Set(available.map((item) => String(item.target)))]
  const matching = available.filter((item) => item.target === kind)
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
  const expires = policy?.expiresAt ? new Date(policy.expiresAt) : undefined
  const destinations = operations.some((name) =>
    ["google.gmail.messages.send", "google.gmail.drafts.create", "resend.emails.send"].includes(name)
  )

  useSavedChange(result._tag === "Success" && !result.waiting, "Access saved", close)

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !result.waiting) close()
      }}
    >
      <DialogContent className="sm:w-[560px]" showClose={!result.waiting}>
        <DialogHeader>
          <DialogTitle>{current ? "Edit app access" : "Grant app access"}</DialogTitle>
          <DialogDescription>
            Choose what the app can do with this account. Direct network access is separate.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            if (result.waiting || pending || blocked) return

            const form = new FormData(event.currentTarget)
            const expiry = String(form.get("expiry") ?? "")
            const daily = form.get("daily")
            const fields = Object.fromEntries(lists.flatMap(([key]) => {
              const value = String(form.get(key) ?? "").trim()
              return value ? [[key, value === "-" ? [] : value.split(/[,\s]+/)]] : []
            }))
            const policy = {
              ...fields,
              ...(daily && { dailyCalls: Number(daily) }),
              ...(expiry && { expiresAt: new Date(expiry).getTime() })
            }
            const row = {
              app,
              environment: stage,
              connection: account,
              kind,
              target,
              slot: String(form.get("slot")),
              operations,
              ...(current && { revision: current.revision }),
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
          <DialogBody className="grid grid-cols-1 gap-3">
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
                options={choices}
                value={app}
                change={setApp}
                disabled={!!current}
              />
              <Choice
                label="Environment"
                options={environment.literals}
                value={stage}
                change={setStage}
                disabled={!!current}
              />
              <label className="grid gap-1.5">
                Slot<Input
                  name="slot"
                  placeholder="research"
                  defaultValue={String(current?.slot ?? "")}
                  readOnly={!!current}
                  required
                />
              </label>
              <Choice
                label="Account"
                loading={accounts._tag === "Initial"}
                options={active.map((item) => ({ id: String(item.id), name: String(item.label) }))}
                value={account}
                change={(id) => {
                  setAccount(id)
                  setKind("")
                  setTarget("")
                  setAllowed(undefined)
                  setOperations([])
                }}
              />
              <Choice
                label="Target type"
                loading={catalog._tag === "Initial" || accounts._tag === "Initial"}
                options={kinds}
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
                  if (id !== target) setOperations([])
                  else if (names) setOperations((previous) => previous.filter((name) => names.includes(name)))
                }}
              />
            </div>
            {target && (
              <fieldset className="grid max-h-44 gap-2 overflow-auto overscroll-contain">
                <legend className="mb-2 font-medium">Operations</legend>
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
                    <label key={name} className="flex cursor-pointer items-start gap-2 text-xs">
                      <Checkbox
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
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1.5">
                Daily call limit (UTC)<Input
                  type="number"
                  min={1}
                  name="daily"
                  defaultValue={String(policy?.dailyCalls ?? "")}
                  placeholder="Unlimited"
                />
              </label>
              <label className="grid gap-1.5">
                Expires (local time)<Input
                  name="expiry"
                  type="datetime-local"
                  defaultValue={expires
                    ? new Date(expires.getTime() - expires.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
                    : ""}
                />
              </label>
            </div>
            <details open={!!policy?.inputFields || !!policy?.outputFields || destinations}>
              <summary className="cursor-pointer font-medium">Field and recipient restrictions</summary>
              <p className="my-2 text-xs text-fg-muted">
                Separate values with commas. Leave a field blank to allow all values or enter a dash to block them all.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {lists.map(([key, label]) =>
                  key !== "destinations" || destinations
                    ? (
                      <label key={key} className="grid gap-1.5">
                        {label}
                        <Input
                          name={key}
                          placeholder="Allow all"
                          defaultValue={policy?.[key]?.length === 0 ? "-" : policy?.[key]?.join(", ") ?? ""}
                        />
                      </label>
                    )
                    : null
                )}
              </div>
            </details>
            {error && <p role="alert" className="text-danger">{error}</p>}
            {result._tag === "Failure" && (
              <p role="alert" className="text-danger">
                {accessFailure(result) ??
                  "Check the environment, selected account and target. Refresh if this grant changed."}
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <DialogClose disabled={result.waiting}>Cancel</DialogClose>
            <Button
              type="submit"
              loading={result.waiting}
              disabled={result.waiting || pending || !!blocked || !app || !target || !operations.length || !provider}
            >
              Save access
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
