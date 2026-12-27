/**
 * List cells the connection pages share: a name beside its logo, and the apps that use an account.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel, AppMark } from "@envoyos/react-host/AppLabel"
import type { ReactNode } from "react"

import { AccountMark } from "./AccountMark.tsx"

/**
 * An account's logo and name.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AccountName({ provider, children }: { provider: string; children: ReactNode }) {
  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-2 align-middle">
      <AccountMark provider={provider} />
      <span className="truncate">{children}</span>
    </span>
  )
}

/**
 * The first app by name, then the logos of up to three more.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function UsedBy({ apps, names }: { apps: ReadonlyArray<string>; names: string }) {
  if (!apps.length) return <span className="text-fg-subtle">No apps</span>

  const [first, ...rest] = apps

  return (
    <span className="inline-flex max-w-full items-center gap-1.5 align-middle" title={names}>
      <AppLabel app={first} />
      {rest.length > 0 && (
        <>
          <span className="sr-only">{names}</span>
          {rest.slice(0, 3).map((app) => <AppMark key={app} app={app} />)}
          {rest.length > 3 && <span aria-hidden="true" className="tabular-nums">+{rest.length - 3}</span>}
        </>
      )}
    </span>
  )
}
