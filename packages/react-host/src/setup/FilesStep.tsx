/**
 * Files and backups from one Cloudflare token, or from the keys of another storage service.
 * @stability unstable
 * @since 0.0.1
 */
import { cloudflarePermissions, type CloudflareResult, type SetupState } from "@envoyos/protocol/Setup"
import { Disclosure } from "@envoyos/ui/collapsible"
import { ArchiveIcon, FolderIcon } from "@envoyos/ui/icons"
import { Radio, RadioGroup } from "@envoyos/ui/radio-group"
import { SettingsRow } from "@envoyos/ui/settings-list"
import { Exit, Redacted } from "effect"
import { useState } from "react"

import { connectCloudflare } from "./SetupAtoms.ts"
import { isSettled, providerLinks, stepOf } from "./SetupModel.ts"
import { useSetupWrite } from "./SetupRequests.ts"
import { Permissions, ProviderLink, SecretField, StepBody, StepForm, StepResult, ValueField } from "./StepParts.tsx"
import { Days, defaultRetention, type Storage, StorageKeys } from "./StorageKeys.tsx"

type Account = Extract<typeof CloudflareResult.Type, { status: "chooseAccount" }>["accounts"][number]

const rows = {
  files: { icon: <FolderIcon />, name: "Files" },
  backups: { icon: <ArchiveIcon />, name: "Backups" }
} as const

function Accounts({ items, value, onChange }: {
  readonly items: ReadonlyArray<Account>
  readonly value: string
  readonly onChange: (value: string) => void
}) {
  return (
    <fieldset className="grid gap-1.5">
      <legend className="mb-1.5 text-[13px] leading-5 font-medium text-fg-muted">
        Which account should hold them?
      </legend>
      <RadioGroup
        aria-label="Cloudflare account"
        value={value}
        onValueChange={(next) => onChange(String(next))}
        className="gap-0 divide-y divide-divider overflow-hidden rounded-lg bg-bg-2 dark:bg-field"
      >
        {items.map((item) => (
          <label key={item.id} className="flex min-h-10 cursor-pointer items-center gap-3 px-3 text-[13px] text-fg">
            <Radio value={item.id} />
            <span className="truncate">{item.name}</span>
          </label>
        ))}
      </RadioGroup>
    </fieldset>
  )
}

function CloudflareToken({ steps, onManual, onConnected }: {
  readonly steps: ReadonlyArray<Storage>
  readonly onManual: () => void
  readonly onConnected: () => void
}) {
  const connect = useSetupWrite(connectCloudflare)
  const [token, setToken] = useState("")
  const [accounts, setAccounts] = useState<ReadonlyArray<Account>>()
  const [account, setAccount] = useState("")
  const [days, setDays] = useState<number | null>(defaultRetention)
  // The answer names the account when a token hides it, and the field then stays for the next attempt.
  const [asksAccount, setAsksAccount] = useState(false)
  const { refusal } = connect
  if (refusal?.field === "account" && !accounts && !asksAccount) setAsksAccount(true)

  const submit = () =>
    connect.submit({
      token: Redacted.make(token.trim()),
      steps,
      ...account.trim() && { account: account.trim() },
      ...days !== null && steps.includes("backups") && { retentionDays: days }
    }).then((exit) => {
      if (Exit.isFailure(exit)) return
      if (exit.value.status === "staged") return onConnected()

      setAccounts(exit.value.accounts)
      setAccount(exit.value.accounts[0]?.id ?? "")
    })

  return (
    <StepForm
      action="Connect"
      pending={connect.pending}
      ready={!!token.trim() && (!accounts && !asksAccount || !!account.trim())}
      submit={submit}
    >
      <ProviderLink href={providerLinks.cloudflare}>Create a token on Cloudflare</ProviderLink>
      <Permissions items={Object.values(cloudflarePermissions)} />
      <SecretField
        label="Cloudflare token"
        value={token}
        onChange={setToken}
        error={refusal && !(refusal.field === "account" && asksAccount) ? refusal.text : undefined}
      />
      {accounts && <Accounts items={accounts} value={account} onChange={setAccount} />}
      {asksAccount && (
        <ValueField
          label="Account ID"
          value={account}
          onChange={setAccount}
          error={refusal?.field === "account" ? refusal.text : undefined}
        />
      )}
      <div className="grid gap-1.5">
        {steps.includes("backups") && (
          <Disclosure label="Keep backups for" trailing={(days ?? defaultRetention) + " days"}>
            <Days value={days} onChange={setDays} />
          </Disclosure>
        )}
        <Disclosure label="Use another S3 service" open={false} onOpenChange={onManual}>{null}</Disclosure>
      </div>
    </StepForm>
  )
}

/**
 * The files and backups step. `only` limits it to one of the two, for a page that lists them apart.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function FilesStep({ state, only }: {
  readonly state: typeof SetupState.Type
  readonly only?: Storage | undefined
}) {
  const shown: ReadonlyArray<Storage> = only ? [only] : ["files", "backups"]
  const missing = shown.filter((step) => !isSettled(stepOf(state, step)))
  const [changing, setChanging] = useState(false)
  const [manual, setManual] = useState(false)
  const settle = () => setChanging(false)

  if (changing || missing.length) {
    const steps = changing ? shown : missing

    return manual
      ? <StorageKeys steps={steps} onCloudflare={() => setManual(false)} onConnected={settle} />
      : <CloudflareToken steps={steps} onManual={() => setManual(true)} onConnected={settle} />
  }

  return (
    <StepBody>
      <StepResult title="Ready" onChange={() => setChanging(true)}>
        {shown.map((step) => {
          const { summary } = stepOf(state, step)

          return <SettingsRow key={step} icon={rows[step].icon} title={rows[step].name} hint={summary} />
        })}
      </StepResult>
    </StepBody>
  )
}
