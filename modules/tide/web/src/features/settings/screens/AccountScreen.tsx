import { useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { AccountAvatar } from "@envoyos/tide-ui/tide/account-avatar"
import { SettingsSection } from "@envoyos/tide-ui/tide/settings/settings-section"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { accountsAtom } from "../../../atoms/accounts.ts"
import { settingsAtom } from "../../../atoms/settings.ts"
import { useAccountRef } from "../../../hooks/useAccountRef.ts"
import { SAMPLE_ACCOUNTS } from "../../../lib/samples.ts"
import { AccountEditor } from "../components/AccountEditor.tsx"
import { ArchiveRow } from "../components/AccountRow.tsx"
import { BriefEditor, BriefFields } from "../components/BriefEditor.tsx"

export function AccountScreen({ id }: { readonly id: string }) {
  const accounts = useAtomValue(accountsAtom)
  const settings = useAtomValue(settingsAtom)
  if (AsyncResult.isFailure(accounts) || AsyncResult.isFailure(settings)) {
    return <p role="alert">Couldn’t load account settings.</p>
  }
  if (!AsyncResult.isSuccess(accounts) || !AsyncResult.isSuccess(settings)) {
    return (
      <Skeleton loading label="Loading account">
        <AccountDetails account={SAMPLE_ACCOUNTS[0]!} timeZone="UTC" loading />
      </Skeleton>
    )
  }
  const account = accounts.value.find((item) => item.id === id)
  if (!account) return <p>This account is unavailable.</p>
  return <AccountDetails account={account} timeZone={settings.value.timeZone} />
}

function AccountDetails(
  { account, timeZone, loading = false }: {
    readonly loading?: boolean
    readonly account: Account
    readonly timeZone: string
  }
) {
  const ref = useAccountRef(account)
  return (
    <div className="grid min-w-0 gap-5">
      <div className="flex min-w-0 items-center gap-3">
        <AccountAvatar account={ref} size="lg" />
        <div className="grid min-w-0">
          <h2 className="truncate text-lg font-bold">{ref.name || account.handle}</h2>
          <span className="truncate text-sm text-fg-muted">@{account.handle}</span>
        </div>
      </div>
      <AccountEditor account={account} />
      <SettingsSection title="Writing brief">
        {loading
          ? <BriefFields account={account} timeZone={timeZone} />
          : <BriefEditor account={account} timeZone={timeZone} />}
      </SettingsSection>
      <div className="border-t border-border pt-2">
        <ArchiveRow account={account} />
      </div>
    </div>
  )
}
