/**
 * Account details for the selected record.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { useState } from "react"
import { RelatedActivity } from "../../../components/RelatedActivity.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { AccountDialog } from "../components/AccountDialog.tsx"
import { useApiSignIn } from "../components/ApiSignIn.tsx"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AccountScreen() {
  const [open, setOpen] = useState(false)
  const screen = useScreen()
  const row = screen.selected
  const { signIn, waiting, failed } = useApiSignIn(() => screen.notify("Account reconnected"))

  if (!row) return null

  return (
    <>
      {row.oauth === true && (
        <>
          <Button
            size="sm"
            variant="secondary"
            loading={waiting}
            disabled={waiting}
            onClick={() => signIn({ reconnect: row.id })}
          >
            Reconnect account
          </Button>
          <p className="mt-2 text-xs text-fg-muted">
            Reconnecting the same account keeps its app access. If you grant fewer permissions, review app access again.
          </p>
          {failed && <p role="alert">Couldn’t reconnect. Check the client registration and your session.</p>}
        </>
      )}
      {row.provider !== "openapi" && row.provider !== "google" && row.provider !== "workspace" && (
        <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>Rotate API key</Button>
      )}
      {open && <AccountDialog current={row} close={() => setOpen(false)} />}
      <p className="mt-2 text-xs text-fg-muted">
        {row.oauth === true ? "OAuth / " + String(row.origin) : row.provider === "openapi"
          ? "To replace a key, disconnect this account and import the document again."
          : "A connection test checks access without sending a message."}
      </p>
      <RelatedActivity {...screen} page="executions" match={(request) => request.connection === row.id} />
    </>
  )
}
