/**
 * Connected accounts grouped by health, with the open account beside the list.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { useParams, useRouterState } from "@tanstack/react-router"
import { useState } from "react"

import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { accountsAtom } from "../atoms/accounts.ts"
import { AccountDialog } from "../components/AccountDialog.tsx"
import { BindingDialog } from "../components/BindingDialog.tsx"
import { ConnectionHeader } from "../components/ConnectionHeader.tsx"
import { ConnectionsSkeleton } from "../components/ConnectionsSkeleton.tsx"
import { type Account, accountHealth } from "../model/account.ts"
import { googleResult } from "../model/googleResult.ts"
import { accountList } from "../model/listings.ts"
import { rememberSetup, setupReturn } from "../model/setupReturn.ts"

function search(state: { location: { searchStr: string } }, key: string) {
  return new URLSearchParams(state.location.searchStr).get(key)
}

function ConsentResult({ accounts }: { accounts: ReadonlyArray<Account> }) {
  const { href } = useScreen()
  const code = useRouterState({ select: (state) => search(state, "google") })
  const oauth = useRouterState({ select: (state) => search(state, "oauth") })
  const imported = useRouterState({ select: (state) => search(state, "imported") })
  const [grant, setGrant] = useState(false)

  const result = googleResult(code) ??
    (oauth
      ? {
        failed: oauth !== "connected",
        message: oauth === "connected"
          ? "Account connected."
          : "Connection failed. Check provider settings and try again."
      }
      : undefined)
  const back = result && !result.failed ? setupReturn("provider") : null

  return (
    <>
      {imported && oauth === "connected" && !back && accounts.some((row) => row.id === imported && row.oauth) && (
        <div className="px-4">
          <Button onClick={() => setGrant(true)}>Grant app access</Button>
          {grant && <BindingDialog initialAccount={imported} close={() => setGrant(false)} />}
        </div>
      )}
      {result && (
        <p
          role={result.failed ? "alert" : "status"}
          className={"px-3 py-2 text-xs @min-[720px]:px-[22px] " + (result.failed ? "text-danger" : "text-fg-muted")}
        >
          {result.message} {back && (
            <a href={back} className="underline" onClick={() => rememberSetup("provider", "")}>
              Continue setup
            </a>
          )} <a className="underline" href={href("accounts")}>Dismiss</a>
        </p>
      )}
    </>
  )
}

function Accounts({ accounts }: { accounts: ReadonlyArray<Account> }) {
  const { connectionId } = useParams({ strict: false })
  const [selection, select] = useState<string>()

  const groups = new Map<string, Array<Account>>()
  for (const account of accounts) {
    const label = accountHealth(account)
    groups.set(label, [...groups.get(label) ?? [], account])
  }
  const active = selection && groups.has(selection) ? selection : undefined
  const selected = accounts.find(({ id }) => id === connectionId)

  return (
    <ResourceList
      listing={accountList}
      header={
        <>
          <ConnectionHeader title="Connected accounts" label="Connect account">
            {(close) => <AccountDialog close={close} />}
          </ConnectionHeader>
          <ConsentResult accounts={accounts} />
        </>
      }
      rows={active ? groups.get(active) ?? accounts : accounts}
      selected={selected}
    >
      <div className="flex flex-wrap gap-2 px-3 pt-4 @min-[720px]:px-[22px]" aria-label="Account health" role="group">
        {[[undefined, accounts] as const, ...groups].map(([label, items]) => (
          <button
            type="button"
            key={label ?? "all"}
            aria-pressed={active === label}
            onClick={() => select(label)}
            className="focus-ring flex items-center gap-2 rounded-lg motion-safe:transition-colors motion-safe:duration-150 border border-hairline px-3 py-2 text-xs text-fg-muted hover:bg-hover aria-pressed:bg-selected aria-pressed:text-fg"
          >
            {label ? <StatusValue name={label} /> : "All accounts"}
            <span className="tabular-nums">{items.length}</span>
          </button>
        ))}
      </div>
    </ResourceList>
  )
}

/**
 * List the owner's accounts. The open account's route renders its controls beside its properties.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AccountsScreen() {
  return (
    <QueryState atom={accountsAtom} name="accounts" pending={<ConnectionsSkeleton />}>
      {(accounts) => <Accounts accounts={accounts} />}
    </QueryState>
  )
}
