import { useAtom, useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@envoyos/tide-ui/dropdown-menu"
import { useHaptics } from "@envoyos/tide-ui/haptics"
import { AccountAvatar } from "@envoyos/tide-ui/tide/account-avatar"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { ChevronDownIcon, LayersIcon } from "lucide-react"
import { useCallback, useMemo } from "react"
import { accountsAtom, accountScopeAtom } from "../../../atoms/accounts.ts"
import { useAccountRef, useAccountRefs } from "../../../hooks/useAccountRef.ts"
import { ALL_ACCOUNTS, toggleScope } from "../../../lib/accountScope.ts"

const NO_ACCOUNTS: ReadonlyArray<Account> = []

function MenuAccount(
  { account, picked, onToggle }: {
    readonly account: Account
    readonly picked: boolean
    readonly onToggle: (account: Account) => void
  }
) {
  const ref = useAccountRef(account)
  const icon = useMemo(() => <AccountAvatar account={ref} size="xs" />, [ref])
  const toggle = useCallback(() => onToggle(account), [account, onToggle])
  return (
    <DropdownMenuCheckboxItem
      value={account.id}
      checked={picked}
      onCheckedChange={toggle}
      closeOnSelect={false}
      icon={icon}
    >
      @{account.handle}
    </DropdownMenuCheckboxItem>
  )
}

const ALL_ICON = <LayersIcon />

// Inside the menu's trigger, so plain images: the trigger's label names them.
function Shown({ accounts }: { readonly accounts: ReadonlyArray<Account> }) {
  const refs = useAccountRefs(accounts)
  return (
    <span aria-hidden="true" className="flex -space-x-2">
      {accounts.map((account) => {
        const ref = refs.get(account.id)
        return ref === undefined ?
          null :
          (
            <AccountAvatar
              key={account.id}
              account={ref}
              size="sm"
              className="ring-2 ring-bg md:max-lg:[&:not(:first-child)]:hidden"
            />
          )
      })}
    </span>
  )
}

export function ScopePicker() {
  const result = useAtomValue(accountsAtom)
  const accounts = AsyncResult.isSuccess(result) ? result.value : NO_ACCOUNTS
  const [scope, setScope] = useAtom(accountScopeAtom)
  const haptic = useHaptics()
  const ids = useMemo(() => accounts.map((account) => account.id), [accounts])
  const toggle = useCallback((account: Account) => {
    haptic("selection")
    setScope(toggleScope(scope, account.id, ids))
  }, [haptic, ids, scope, setScope])
  const all = useCallback(() => {
    haptic("selection")
    setScope(ALL_ACCOUNTS)
  }, [haptic, setScope])

  const picked = useMemo(() => accounts.filter((account) => scope.includes(account.id)), [accounts, scope])

  if (AsyncResult.isInitial(result)) {
    return <div aria-hidden="true" className="h-12 shrink-0 rounded-full bg-field md:max-lg:w-12" />
  }
  if (accounts.length === 0) return null
  const showsAll = picked.length === 0
  const shown = showsAll ? accounts : picked
  const shownLabel = showsAll && accounts.length > 1
    ? "All accounts"
    : shown.map((account) => `@${account.handle}`).join(", ")
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        variant="ghost"
        size="sm"
        aria-label={`Accounts shown: ${shownLabel}`}
        className="h-12 w-full justify-start gap-2 rounded-full px-3 md:max-lg:size-12 md:max-lg:justify-center md:max-lg:p-0"
      >
        <Shown accounts={shown.slice(0, 2)} />
        <span className="min-w-0 flex-1 truncate text-start md:max-lg:hidden">{shownLabel}</span>
        <ChevronDownIcon aria-hidden="true" className="size-4 text-icon md:max-lg:hidden" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-[232px]">
        <DropdownMenuGroup>
          <DropdownMenuCheckboxItem
            value="all"
            checked={showsAll}
            onCheckedChange={all}
            closeOnSelect={false}
            icon={ALL_ICON}
          >
            All accounts
          </DropdownMenuCheckboxItem>
          <DropdownMenuSeparator />
          {accounts.map((account) => (
            <MenuAccount
              key={account.id}
              account={account}
              picked={scope.includes(account.id)}
              onToggle={toggle}
            />
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
