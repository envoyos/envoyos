/**
 * Connected accounts: whether each one works, and which apps use it.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { Alert } from "@envoyos/ui/alert"
import { Button, buttonVariants } from "@envoyos/ui/button"
import { DropdownMenuItem } from "@envoyos/ui/dropdown-menu"
import { PlusIcon } from "@envoyos/ui/icons"
import { useNavigate, useParams, useRouterState } from "@tanstack/react-router"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { RowMenu } from "../../../components/RowMenu.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { accountsAtom } from "../atoms/accounts.ts"
import { serviceAppsAtom } from "../atoms/apps.ts"
import { bindingsAtom } from "../atoms/bindings.ts"
import { ConnectDialog } from "../components/ConnectDialog.tsx"
import { ConnectionsSkeleton } from "../components/ConnectionsSkeleton.tsx"
import { useAccountActions } from "../components/useAccountActions.tsx"
import { type Account, accountHealth, accountRow } from "../model/account.ts"
import { accountActions } from "../model/accountActions.ts"
import { consentResult } from "../model/consentResult.ts"
import { accountList, accountRecord, type AccountRow } from "../model/listings.tsx"
import { rememberSetup, setupReturn } from "../model/setupReturn.ts"

function RowActions({ account }: { account: AccountRow }) {
  const controls = useAccountActions(account)
  const available = (["test", "reconnect", "disconnect"] as const).filter((action) =>
    accountActions[action].available(account)
  )
  const broken = accountHealth(account) === "Needs reconnecting" && available.includes("reconnect")
  const run = { test: controls.check, reconnect: controls.reconnect, disconnect: controls.disconnect }

  return (
    <span className="relative z-10 flex items-center justify-end gap-2">
      {broken && (
        <Button size="sm" variant="secondary" loading={controls.reconnecting} onClick={controls.reconnect}>
          Reconnect
        </Button>
      )}
      {available.length > 0 && (
        <RowMenu label={account.label}>
          {available.map((action) => (
            <DropdownMenuItem key={action} destructive={accountActions[action].danger} onSelect={run[action]}>
              {accountActions[action].label}
            </DropdownMenuItem>
          ))}
        </RowMenu>
      )}
      {controls.dialog}
    </span>
  )
}

// What a provider's sign-in page answered. Success opens the apps step; a failure says what to do.
function useConsentResult(accounts: ReadonlyArray<Account>) {
  const { href } = useScreen()
  const navigate = useNavigate()
  const search = useRouterState({ select: (state) => state.location.searchStr })
  const params = new URLSearchParams(search)
  const result = consentResult(params)
  const account = result && !result.failed ? params.get("account") : null
  const back = result && !result.failed ? setupReturn("provider") : null

  return {
    notice: result && (result.failed || back || !account) && (
      <div className="px-3 pt-3 @min-[720px]:px-[22px]">
        <Alert
          tone={result.failed ? "danger" : "success"}
          announce
          action={
            <span className="flex gap-2">
              {back && (
                <a
                  className={buttonVariants({ size: "sm" })}
                  href={back}
                  onClick={() => rememberSetup("provider", "")}
                >
                  Continue setup
                </a>
              )}
              <a className={buttonVariants({ size: "sm", variant: "ghost" })} href={href("accounts")}>Dismiss</a>
            </span>
          }
        >
          {result.message}
        </Alert>
      </div>
    ),
    // An app that sent the owner here gets the account back, so its own page asks what comes next.
    connected: account && !back && accounts.some((item) => item.id === account) ? account : undefined,
    dismiss: () => void navigate({ to: "/accounts", search: true, replace: true })
  }
}

const listing = { ...accountList, actions: (row: AccountRow) => <RowActions account={row} /> }

function Accounts({ accounts }: { accounts: ReadonlyArray<Account> }) {
  const { connectionId } = useParams({ strict: false })
  const bindings = Option.getOrElse(AsyncResult.value(useAtomValue(bindingsAtom)), () => [])
  const apps = Option.getOrElse(AsyncResult.value(useAtomValue(serviceAppsAtom)), () => [])
  const [adding, add] = useState(false)
  const { notice, connected, dismiss } = useConsentResult(accounts)

  const rows = accounts.map((account) =>
    accountRow(
      account,
      apps.filter((app) => bindings.some((row) => row.active && row.connection === account.id && row.app === app.id))
    )
  )

  return (
    <>
      <ResourceList
        listing={listing}
        record={accountRecord}
        header={notice}
        rows={rows}
        selected={rows.find(({ id }) => id === connectionId)}
        action={
          <Button size="sm" onClick={() => add(true)}>
            <PlusIcon size={14} />
            Connect account
          </Button>
        }
      />
      {adding && <ConnectDialog close={() => add(false)} />}
      {connected && !adding && <ConnectDialog key={connected} account={connected} close={dismiss} />}
    </>
  )
}

/**
 * List the owner's accounts. The open account's route renders its page.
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
