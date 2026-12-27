/**
 * One app's access to one account: what it may do, its limits, and what it did.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { useFormat } from "@envoyos/ui/format-provider"
import { Identifier } from "@envoyos/ui/identifier"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { useParams } from "@tanstack/react-router"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { NotFound } from "../../../components/NotFound.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { providerLabel } from "../../../lib/providers.ts"
import { accountsAtom } from "../atoms/accounts.ts"
import { bindingsAtom } from "../atoms/bindings.ts"
import { operationsAtom } from "../atoms/tools.ts"
import { BindingDialog } from "../components/BindingDialog.tsx"
import { RecentRequests } from "../components/RecentRequests.tsx"
import { AccountName } from "../components/RecordCells.tsx"
import { RecordDetails } from "../components/RecordDetails.tsx"
import { RevokeBinding } from "../components/RevokeBinding.tsx"
import { ToolTry } from "../components/ToolTry.tsx"
import { accessLabel, targetName } from "../model/access.ts"
import { type Binding, bindingStatus } from "../model/binding.ts"
import { bindingActions } from "../model/bindingActions.ts"

const link = "inline-flex min-w-0 underline-offset-2 hover:underline"

function Details({ binding }: { binding: Binding }) {
  const { href } = useScreen()
  const format = useFormat()
  const [open, setOpen] = useState<"edit" | "revoke">()
  const accounts = Option.getOrElse(AsyncResult.value(useAtomValue(accountsAtom)), () => [])
  const operations = Option.getOrElse(AsyncResult.value(useAtomValue(operationsAtom)), () => [])

  const account = accounts.find(({ id }) => id === binding.connection)
  const status = bindingStatus(binding, account, Date.now())
  const { policy } = binding
  const describe = (name: string) => operations.find((item) => item.name === name)?.description ?? name
  const limits: ReadonlyArray<readonly [string, string | undefined]> = [
    ["Requests per day", policy?.dailyCalls === undefined ? undefined : format.number(policy.dailyCalls)],
    [
      status === "Expired" ? "Stopped" : "Stops",
      policy?.expiresAt === undefined ? undefined : format.dateTime(policy.expiresAt)
    ],
    ["Can send", policy?.inputFields && (policy.inputFields.join(", ") || "Nothing")],
    ["Can see", policy?.outputFields && (policy.outputFields.join(", ") || "Nothing")],
    ["Can email", policy?.destinations?.join(", ")]
  ]

  return (
    <div className="grid gap-6">
      <SettingsList>
        <SettingsRow title="App">
          <AppLabel app={binding.app} />
        </SettingsRow>
        <SettingsRow title="Account">
          <a className={link} href={href("accounts", binding.connection)}>
            <AccountName provider={binding.provider}>
              {account?.label ?? providerLabel("account", binding.provider)}
            </AccountName>
          </a>
        </SettingsRow>
        {binding.kind !== "account" && (
          <SettingsRow title={targetName(binding.kind)}>
            <span className="wrap-anywhere">{binding.targetLabel ?? binding.target}</span>
          </SettingsRow>
        )}
        {binding.operations.length > 0 && (
          <SettingsRow
            title="Can"
            hint={binding.operations.map(describe).join(". ") + "."}
          >
            {accessLabel(binding.operations, operations)}
          </SettingsRow>
        )}
        {limits.map(([label, value]) =>
          value !== undefined && (
            <SettingsRow key={label} title={label}>
              <span className="tabular-nums wrap-anywhere">{value}</span>
            </SettingsRow>
          )
        )}
        <SettingsRow
          title={status === "Paused"
            ? "Waiting for the account"
            : binding.active
            ? "Change access"
            : "This access is off"}
          hint={status === "Paused" ? "Reconnect the account to start it again." : undefined}
        >
          {status === "Paused"
            ? <a className={link + " text-accent-700"} href={href("accounts", binding.connection)}>Open account</a>
            : (
              <Button size="sm" variant="secondary" onClick={() => setOpen("edit")}>
                {binding.active ? "Edit" : "Turn on"}
              </Button>
            )}
          {bindingActions.revoke.available(binding) && (
            <Button size="sm" variant="danger-soft" onClick={() => setOpen("revoke")}>
              {bindingActions.revoke.label}
            </Button>
          )}
        </SettingsRow>
      </SettingsList>
      <RecentRequests match={(request) => request.binding === binding.id} />
      {binding.active && (
        <Disclosure label="Try it" className="px-1">
          <ToolTry key={binding.revision} binding={binding} />
        </Disclosure>
      )}
      <RecordDetails
        rows={[
          ["Name in the app", binding.slot],
          ["Target", <Identifier key="target" value={binding.target} />],
          ["ID", <Identifier key="id" value={binding.id} />]
        ]}
      />
      {open === "edit" && <BindingDialog current={binding} close={() => setOpen(undefined)} />}
      {open === "revoke" && <RevokeBinding binding={binding} close={() => setOpen(undefined)} />}
    </div>
  )
}

/**
 * The access the route names. The list route renders its pending and failure states.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BindingScreen() {
  const { bindingId } = useParams({ from: "/_app/bindings/$bindingId" })
  const { href, view, name } = useScreen()
  const result = useAtomValue(bindingsAtom)
  const binding = Option.getOrElse(AsyncResult.value(result), () => []).find(({ id }) => id === bindingId)

  if (!binding) {
    return AsyncResult.isSuccess(result) && (
      <NotFound
        title="We couldn’t find this app access"
        description="It may have been removed."
        back={{ href: href(view.page), label: "Back to " + name.toLowerCase() }}
      />
    )
  }

  return <Details key={binding.id} binding={binding} />
}
