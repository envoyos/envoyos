/**
 * Resolve signed requests against the current owner's saved accounts.
 * @stability unstable
 * @since 0.0.1
 */
import type { Installed } from "@envoyos/api/Installations"
import type { Requirement, Setup } from "@envoyos/protocol/Integrations"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useRouter } from "@tanstack/react-router"
import { Exit } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { humanize } from "../../../lib/humanize.ts"
import { accountsAtom } from "../atoms/accounts.ts"
import { bindingsAtom, denySetup, setupAccount } from "../atoms/bindings.ts"
import type { Account } from "../model/account.ts"
import type { Binding } from "../model/binding.ts"
import { AccountDialog } from "./AccountDialog.tsx"
import { AccountMark } from "./AccountMark.tsx"
import { BindingDialog } from "./BindingDialog.tsx"
import { RevokeBinding } from "./RevokeBinding.tsx"

function Ticket({ ticket, review, settle }: { ticket: string; review: () => void; settle: () => void }) {
  const deny = useWrite(denySetup(ticket))

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant="ghost"
        loading={deny.pending}
        disabled={deny.pending}
        onClick={() =>
          void deny.submit().then((exit) => {
            if (Exit.isSuccess(exit)) settle()
          })}
      >
        Deny request
      </Button>
      <Button size="sm" disabled={deny.pending} onClick={review}>Review request</Button>
      {deny.result._tag === "Failure" && (
        <p role="alert" className="w-full text-danger">
          {failureMessage(deny.result) ?? "Couldn’t deny this request. Try again."}
        </p>
      )}
    </div>
  )
}

/**
 * The accounts an installed app asks for, the grants it holds, and the setup request in the URL hash.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationAccounts({ app }: { app: typeof Installed.Type }) {
  const router = useRouter()
  const bindings = useAtomValue(bindingsAtom)
  const accounts = useAtomValue(accountsAtom)
  const request = useWrite(setupAccount(app.id))
  const [connect, setConnect] = useState<{ item: typeof Requirement.Type; current?: Account }>()
  const [revoke, setRevoke] = useState<Binding>()
  const [setup, setSetup] = useState<typeof Setup.Type>()
  const [imported, setImported] = useState<string>()
  const [ticket, setTicket] = useState(new URLSearchParams(location.hash.slice(1)).get("setup"))

  const items = app.connections ?? []
  const item = items.find((row) => row.slot === setup?.slot)
  const rows = AsyncResult.isSuccess(bindings) ? bindings.value.filter((row) => row.app === app.id) : []
  const saved = AsyncResult.isSuccess(accounts) ? accounts.value : []

  // A settled request must not offer its buttons again after a reload.
  function settle() {
    setTicket(null)
    router.history.replace(location.pathname + location.search)
  }

  function start(slot?: string, account?: string) {
    setImported(account)
    setSetup(undefined)
    void request.submit(slot ? { setup: slot } : { status: ticket ?? "" }).then((exit) => {
      if (Exit.isFailure(exit)) return

      setSetup(exit.value)
      // The ticket was already approved or denied elsewhere.
      if (exit.value.id === ticket && exit.value.state !== "pending") settle()
    })
  }

  return (
    <section aria-label="Accounts" className="grid gap-3 rounded-xl border border-hairline p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">Accounts</h3>
        {ticket && <Ticket key={ticket} ticket={ticket} review={() => start()} settle={settle} />}
      </div>
      {items.map((requirement) => {
        const linked = rows.filter((row) =>
          row.slot === requirement.slot || requirement.multiple && row.slot.startsWith(requirement.slot + ".")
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
                <div className="flex flex-wrap items-center gap-2" key={row.id}>
                  <span>{account?.label ?? row.connection}</span>
                  <span className="text-fg-muted">{row.target}</span>
                  {row.operations.length > 0 && (
                    <span className="text-xs text-fg-muted">{row.operations.map(humanize).join(", ")}</span>
                  )}
                  {row.active
                    ? <Button size="sm" variant="ghost" onClick={() => setRevoke(row)}>Unlink</Button>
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
                disabled={request.pending || !AsyncResult.isSuccess(bindings)}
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
      {revoke && <RevokeBinding binding={revoke} close={() => setRevoke(undefined)} />}
      {connect && (
        <AccountDialog
          requirement={connect.item}
          grantImported={(account) => start(connect.item.slot, account)}
          {...connect.current && { current: connect.current }}
          close={() => setConnect(undefined)}
        />
      )}
      {item && setup?.state === "pending" && (
        <BindingDialog
          request={{ rows, app: app.id, id: setup.id, requirement: item }}
          {...imported && { initialAccount: imported }}
          {...!item.multiple && { current: rows.find((row) => row.slot === item.slot) }}
          close={(done) => {
            setSetup(undefined)
            if (done && ticket) settle()
          }}
        />
      )}
      {setup && setup.state !== "pending" && (
        <p role="status">Request {setup.state}. Choose an account to start again.</p>
      )}
      {[bindings, accounts, request.result].some((entry) => entry._tag === "Failure") && (
        <p role="alert">Couldn’t load this request. Check access and try again.</p>
      )}
    </section>
  )
}
