/**
 * Resolve signed requests against the current owner's saved accounts.
 * @stability unstable
 * @since 0.0.1
 */
import type { Installed } from "@envoyos/api/Installations"
import { type Requirement, Setup } from "@envoyos/protocol/Integrations"
import { useMutation, useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { useRouter } from "@tanstack/react-router"
import { Schema } from "effect"
import { useState } from "react"
import { useScreen } from "../../../hooks/useScreen.ts"
import { type Entry, humanize } from "../../../lib/records.ts"
import { AccountDialog } from "./AccountDialog.tsx"
import { AccountMark } from "./AccountMark.tsx"
import { BindingDialog } from "./BindingDialog.tsx"

/** @internal */
export function ApplicationAccounts({ app }: { app: typeof Installed.Type }) {
  const { operator, view, act } = useScreen()
  const router = useRouter()
  const { result, refresh: refreshBindings } = useQuery(
    operator.list({ ...view, page: "bindings", id: "", before: "" })
  )
  const { result: accounts, refresh: refreshAccounts } = useQuery(
    operator.list({ ...view, page: "accounts", id: "", before: "" })
  )
  const request = useMutation(operator.command("setupAccount"))
  const deny = useMutation(operator.command("denySetup"))
  const [connect, setConnect] = useState<{ item: typeof Requirement.Type; current?: Entry }>()
  const [choose, setChoose] = useState(false)
  const [imported, setImported] = useState<string>()
  const [ticket, setTicket] = useState(new URLSearchParams(location.hash.slice(1)).get("setup"))
  const setup = request.result._tag === "Success" && Schema.is(Setup)(request.result.value)
    ? request.result.value
    : undefined
  const items = app.connections ?? []
  const item = items.find((row) => row.slot === setup?.slot)
  const rows = result._tag === "Success" ? result.value.filter((row) => row.app === app.id) : []
  const saved = accounts._tag === "Success" ? accounts.value : []

  // A settled request must not offer its buttons again after a reload.
  function settle() {
    setTicket(null)
    router.history.replace(location.pathname + location.search)
  }

  function start(slot?: string, account?: string) {
    setImported(account)
    setChoose(true)
    request.submit({
      row: { app: app.id, ...slot ? { slot } : { status: ticket } },
      key: crypto.randomUUID(),
      value: ""
    })
  }

  return (
    <section aria-label="Accounts" className="grid gap-3 rounded-xl border border-hairline p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">Accounts</h3>
        {ticket && deny.result._tag !== "Success" && (
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                void deny.submitExit({ row: { id: ticket }, key: crypto.randomUUID(), value: "" }).then((exit) => {
                  if (exit._tag === "Success") settle()
                })}
            >
              Deny request
            </Button>
            <Button size="sm" onClick={() => start()}>Review request</Button>
          </div>
        )}
      </div>
      {items.map((requirement) => {
        const linked = rows.filter((row) =>
          row.slot === requirement.slot || requirement.multiple && String(row.slot).startsWith(requirement.slot + ".")
        )
        return (
          <div key={requirement.slot} className="grid gap-2 border-t border-hairline pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <AccountMark provider={requirement.provider} />
              <strong>{requirement.slot}</strong>
              <span className="text-xs text-fg-muted">
                {requirement.required ? "Required" : "Optional"} for{" "}
                {requirement.scope === "app" ? "this app" : "your account"}
              </span>
            </div>
            <p>{requirement.purpose}</p>
            <details className="text-xs text-fg-muted">
              <summary className="cursor-pointer">Requested permissions</summary>
              {requirement.operations.map((name) => <p key={name} title={name} className="mt-1">{humanize(name)}</p>)}
              {requirement.optionalOperations?.map((name) => (
                <p key={name} title={name} className="mt-1">{humanize(name)} (optional)</p>
              ))}
            </details>
            {linked.map((row) => {
              const account = saved.find((entry) => entry.id === row.connection)
              return (
                <div className="flex flex-wrap items-center gap-2" key={String(row.id)}>
                  <span>{String(account?.label ?? row.connection)}</span>
                  <span className="text-fg-muted">{String(row.target)}</span>
                  {Array.isArray(row.operations) && row.operations.length > 0 && (
                    <span className="text-xs text-fg-muted">
                      {row.operations.map((name) => humanize(String(name))).join(", ")}
                    </span>
                  )}
                  {row.active
                    ? <Button size="sm" variant="ghost" onClick={() => act("unbind", row)}>Unlink</Button>
                    : account && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setConnect({ item: requirement, current: account })}
                      >
                        Reconnect
                      </Button>
                    )}
                </div>
              )
            })}
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={request.result.waiting || result._tag !== "Success"}
                onClick={() => start(requirement.slot)}
              >
                Choose account
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConnect({ item: requirement })}>
                Connect new account
              </Button>
            </div>
          </div>
        )
      })}
      {connect && (
        <AccountDialog
          requirement={connect.item}
          grantImported={(account) => start(connect.item.slot, account)}
          {...connect.current && { current: connect.current }}
          close={() => {
            setConnect(undefined)
            refreshAccounts()
          }}
        />
      )}
      {choose && !request.result.waiting && item && setup?.state === "pending" && (
        <BindingDialog
          request={{ rows, app: app.id, id: setup.id, requirement: item }}
          {...imported && { initialAccount: imported }}
          {...!item.multiple && { current: rows.find((row) => row.slot === item.slot) }}
          close={(saved) => {
            setChoose(false)
            if (saved) {
              if (ticket === setup.id) settle()
              refreshBindings()
            }
          }}
        />
      )}
      {choose && !request.result.waiting && setup && setup.state !== "pending" && (
        <p role="status">Request {setup.state}. Choose an account to start again.</p>
      )}
      {[result, accounts, request.result, deny.result].some((entry) => entry._tag === "Failure") && (
        <p role="alert">Couldn’t load this request. Check access and try again.</p>
      )}
    </section>
  )
}
