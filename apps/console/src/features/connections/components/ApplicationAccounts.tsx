/**
 * The accounts one installed app asks for, answered in place.
 * @stability unstable
 * @since 0.0.1
 */
import type { Installed } from "@envoyos/api/Installations"
import type { Requirement, Setup } from "@envoyos/protocol/Integrations"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { DropdownMenuItem } from "@envoyos/ui/dropdown-menu"
import { InfoTip } from "@envoyos/ui/info-tip"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { useRouter } from "@tanstack/react-router"
import { Exit, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { RowMenu } from "../../../components/RowMenu.tsx"
import { useWrite } from "../../../hooks/useWrite.ts"
import { humanize } from "../../../lib/humanize.ts"
import { providerLabel } from "../../../lib/providers.ts"
import { accountsAtom } from "../atoms/accounts.ts"
import { bindingsAtom, denySetup, setupAccount } from "../atoms/bindings.ts"
import { operationsAtom } from "../atoms/tools.ts"
import { accessLabel } from "../model/access.ts"
import type { Account } from "../model/account.ts"
import type { Binding } from "../model/binding.ts"
import { AccountMark } from "./AccountMark.tsx"
import { BindingDialog } from "./BindingDialog.tsx"
import { ConnectDialog } from "./ConnectDialog.tsx"
import { RevokeBinding } from "./RevokeBinding.tsx"

function Ticket({ ticket, review, settle }: { ticket: string; review: () => void; settle: () => void }) {
  const deny = useWrite(denySetup(ticket))

  return (
    <SettingsRow title="This app asks to use an account" hint={deny.message()}>
      <Button
        size="sm"
        variant="secondary"
        loading={deny.pending}
        disabled={deny.pending}
        onClick={() =>
          void deny.submit().then((exit) => {
            if (Exit.isSuccess(exit)) settle()
          })}
      >
        Deny
      </Button>
      <Button size="sm" disabled={deny.pending} onClick={review}>Review</Button>
    </SettingsRow>
  )
}

/**
 * One row for each account the app asks for, with the account it uses now, and the setup request in the URL hash.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationAccounts({ app }: { app: typeof Installed.Type }) {
  const router = useRouter()
  const bindings = useAtomValue(bindingsAtom)
  const accounts = useAtomValue(accountsAtom)
  const operations = Option.getOrElse(AsyncResult.value(useAtomValue(operationsAtom)), () => [])
  const request = useWrite(setupAccount(app.id))
  const [connect, setConnect] = useState<{ item: typeof Requirement.Type; current?: Account }>()
  const [open, setOpen] = useState<{ action: "edit" | "revoke"; row: Binding }>()
  const [setup, setSetup] = useState<typeof Setup.Type>()
  const [added, setAdded] = useState<string>()
  const [ticket, setTicket] = useState(new URLSearchParams(location.hash.slice(1)).get("setup"))

  const items = app.connections ?? []
  const item = items.find((row) => row.slot === setup?.slot)
  const rows = AsyncResult.isSuccess(bindings) ? bindings.value.filter((row) => row.app === app.id) : []
  const saved = AsyncResult.isSuccess(accounts) ? accounts.value : []
  const describe = (name: string) =>
    operations.find((operation) => operation.name === name)?.description ?? humanize(name)

  // A settled request must not offer its buttons again after a reload.
  function settle() {
    setTicket(null)
    router.history.replace(location.pathname + location.search)
  }

  function start(slot?: string, account?: string) {
    setAdded(account)
    setSetup(undefined)
    void request.submit(slot ? { setup: slot } : { status: ticket ?? "" }).then((exit) => {
      if (Exit.isFailure(exit)) return

      setSetup(exit.value)
      // The ticket was already approved or denied elsewhere.
      if (exit.value.id === ticket && exit.value.state !== "pending") settle()
    })
  }

  return (
    <SettingsList aria-label="Accounts" title="Accounts" level={3}>
      {ticket && <Ticket key={ticket} ticket={ticket} review={() => start()} settle={settle} />}
      {items.map((requirement) => {
        const linked = rows.filter((row) =>
          row.slot === requirement.slot || requirement.multiple && row.slot.startsWith(requirement.slot + ".")
        )
        const usable = saved.some((account) => account.provider === requirement.provider && account.state === "active")
        const service = providerLabel("account", requirement.provider)
        // One slot holds one account, unless the app takes several.
        const free = requirement.multiple || !linked.some((row) => row.active)

        return (
          <div key={requirement.slot}>
            <SettingsRow
              icon={<AccountMark provider={requirement.provider} />}
              title={
                <>
                  {service}
                  <InfoTip label={"What it does with " + service}>
                    <ul className="grid gap-1">
                      {requirement.operations.map((name) => <li key={name}>{describe(name)}</li>)}
                      {requirement.optionalOperations?.map((name) => <li key={name}>{describe(name)} (optional)</li>)}
                    </ul>
                  </InfoTip>
                </>
              }
              hint={requirement.purpose + (requirement.required ? "" : " Optional.")}
            >
              {free && (
                <>
                  {usable && (
                    <Button size="sm" variant="ghost" onClick={() => setConnect({ item: requirement })}>
                      Connect new
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={request.pending}
                    disabled={request.pending || !AsyncResult.isSuccess(bindings)}
                    onClick={() => usable ? start(requirement.slot) : setConnect({ item: requirement })}
                  >
                    {usable ? "Choose account" : "Connect"}
                  </Button>
                </>
              )}
            </SettingsRow>
            {linked.map((row) => {
              const account = saved.find((entry) => entry.id === row.connection)
              const name = account?.label ?? service

              return (
                <SettingsRow
                  key={row.id}
                  className="pt-0 pl-12"
                  title={<span className="font-normal wrap-anywhere">{name}</span>}
                  hint={row.active
                    ? accessLabel(row.operations, operations) +
                      (row.kind === "account" ? "" : " in " + (row.targetLabel ?? row.target))
                    : "Off"}
                >
                  {row.active
                    ? (
                      <RowMenu label={name}>
                        <DropdownMenuItem onSelect={() => setOpen({ action: "edit", row })}>
                          Change access
                        </DropdownMenuItem>
                        <DropdownMenuItem destructive onSelect={() => setOpen({ action: "revoke", row })}>
                          Remove access
                        </DropdownMenuItem>
                      </RowMenu>
                    )
                    : account && account.state !== "active" && account.state !== "disconnected" && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setConnect({ item: requirement, current: account })}
                      >
                        Reconnect
                      </Button>
                    )}
                </SettingsRow>
              )
            })}
          </div>
        )
      })}
      {setup && setup.state !== "pending" && (
        <p role="status" className="px-4 py-3 text-[13px] text-fg-muted">
          This request is already {setup.state}. Choose an account to start again.
        </p>
      )}
      {[bindings, accounts, request.result].some((entry) => entry._tag === "Failure") && (
        <p role="alert" className="px-4 py-3 text-[13px] text-danger-fg">
          {request.message() ?? "Couldn’t load the accounts. Reload the page to try again."}
        </p>
      )}
      {open?.action === "revoke" && <RevokeBinding binding={open.row} close={() => setOpen(undefined)} />}
      {open?.action === "edit" && <BindingDialog current={open.row} close={() => setOpen(undefined)} />}
      {connect && (
        <ConnectDialog
          requirement={connect.item}
          current={connect.current}
          granted={(account) => start(connect.item.slot, account)}
          close={() => setConnect(undefined)}
        />
      )}
      {item && setup?.state === "pending" && (
        <BindingDialog
          request={{ app: app.id, id: setup.id, requirement: item }}
          account={added}
          current={item.multiple ? undefined : rows.find((row) => row.slot === item.slot)}
          close={(done) => {
            setSetup(undefined)
            if (done && ticket) settle()
          }}
        />
      )}
    </SettingsList>
  )
}
