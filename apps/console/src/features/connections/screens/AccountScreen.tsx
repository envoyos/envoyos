/**
 * One connected account: its actions, sign-in, app access and recent requests.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useParams } from "@tanstack/react-router"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { NotFound } from "../../../components/NotFound.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize } from "../../../lib/humanize.ts"
import { accountsAtom } from "../atoms/accounts.ts"
import { bindingsAtom } from "../atoms/bindings.ts"
import { AccountActions } from "../components/AccountActions.tsx"
import { AccountDialog } from "../components/AccountDialog.tsx"
import { useApiSignIn } from "../components/ApiSignIn.tsx"
import { RecentRequests } from "../components/RecentRequests.tsx"
import type { Account } from "../model/account.ts"

function AppAccess({ account }: { account: string }) {
  const { href } = useScreen()
  const bindings = Option.getOrElse(AsyncResult.value(useAtomValue(bindingsAtom)), () => [])
  const linked = bindings.filter(({ connection }) => connection === account)

  if (!linked.length) return null

  return (
    <section className="my-5">
      <h3 className="mb-3 font-medium">App access</h3>
      <ol className="ml-1 border-l border-hairline">
        {linked.map((binding) => (
          <li key={binding.id} className="relative pb-4 pl-4 text-xs last:pb-0">
            <span className="absolute top-1 -left-[4.5px] size-2 rounded-full border border-icon-muted bg-bg" />
            <span className="font-medium">{binding.slot}</span>
            <span className="ml-3 text-fg-muted">{binding.app}</span>
            <p className="mt-1 text-fg-muted">{binding.operations.map(humanize).join(", ")}</p>
            <a className="mt-1 inline-block hover:underline" href={href("bindings", binding.id)}>View app access</a>
          </li>
        ))}
      </ol>
    </section>
  )
}

function Details({ account }: { account: Account }) {
  const [open, setOpen] = useState(false)
  const { signIn, waiting, failed } = useApiSignIn()

  return (
    <>
      <AccountActions account={account} />
      {account.oauth === true && (
        <>
          <Button
            size="sm"
            variant="secondary"
            loading={waiting}
            disabled={waiting}
            onClick={() => signIn({ reconnect: account.id })}
          >
            Reconnect account
          </Button>
          <p className="mt-3 text-xs text-fg-muted">
            Reconnecting the same account keeps its app access. If you grant fewer permissions, review app access again.
          </p>
          {failed && <p role="alert">Couldn’t reconnect. Check the client registration and your session.</p>}
        </>
      )}
      {!["openapi", "google", "workspace"].includes(account.provider) && (
        <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>Rotate API key</Button>
      )}
      {open && <AccountDialog current={account} close={() => setOpen(false)} />}
      <p className="mt-2 text-xs text-fg-muted">
        {account.oauth === true ? "OAuth / " + (account.origin ?? "") : account.provider === "openapi"
          ? "To replace a key, disconnect this account and import the document again."
          : "A connection test checks access without sending a message."}
      </p>
      <AppAccess account={account.id} />
      <RecentRequests match={(request) => request.connection === account.id} />
    </>
  )
}

/**
 * The account the route names. The list route renders its pending and failure states.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AccountScreen() {
  const { connectionId } = useParams({ from: "/_app/accounts/$connectionId" })
  const { href, view, name } = useScreen()
  const result = useAtomValue(accountsAtom)
  const account = Option.getOrElse(AsyncResult.value(result), () => []).find(({ id }) => id === connectionId)

  if (!account) {
    return AsyncResult.isSuccess(result) && (
      <NotFound
        title="We couldn’t find this connected account"
        description="It may have been removed."
        back={{ href: href(view.page), label: "Back to " + name.toLowerCase() }}
      />
    )
  }

  return <Details key={account.id} account={account} />
}
