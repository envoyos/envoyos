/**
 * The callback address each account provider needs, for an owner who registers their own sign-in app there.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Alert } from "@envoyos/ui/alert"
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { CopyButton } from "@envoyos/ui/copy-button"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Status } from "@envoyos/ui/status"

import { providerLabels } from "../../../lib/providers.ts"
import { registrationsAtom } from "../../connections/atoms/accounts.ts"

function Callbacks() {
  const clients = useAtomValue(registrationsAtom)
  const refresh = useAtomRefresh(registrationsAtom)

  if (clients._tag === "Initial") {
    return (
      <div role="status" aria-label="Loading account sign-in">
        <SkeletonBox width="100%" height={160} radius={12} />
      </div>
    )
  }
  if (clients._tag === "Failure") {
    return (
      <Alert announce tone="danger" action={<Button size="sm" variant="secondary" onClick={refresh}>Retry</Button>}>
        Couldn’t load the sign-in settings.
      </Alert>
    )
  }

  return (
    <SettingsList description="Give this address to the provider when you register your own sign-in app.">
      {clients.value.map((row) => {
        const name = providerLabels.account[row.provider]

        return (
          <SettingsRow
            key={row.provider}
            className="flex-nowrap gap-x-3"
            icon={<ProviderMark provider={row.provider} />}
            title={name}
            hint={
              <span className="grid gap-0.5">
                <code className="select-all wrap-anywhere">{row.callback}</code>
                {row.missing.length > 0 && (
                  <span className="wrap-anywhere">Set {row.missing.join(" and ")} on the server.</span>
                )}
              </span>
            }
          >
            {!row.missing.length && <Status kind="success">On</Status>}
            <CopyButton
              iconOnly
              size="sm"
              variant="ghost"
              value={row.callback}
              label={"Copy the address for " + name}
            />
          </SettingsRow>
        )
      })}
    </SettingsList>
  )
}

/**
 * The sign-in apps, read only once the owner opens them.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SignInCallbacks() {
  return (
    <Disclosure label="Account sign-in">
      <Callbacks />
    </Disclosure>
  )
}
