/**
 * Row menus for MCP clients and sessions.
 * @stability unstable
 * @since 0.0.1
 */
import type { Client as clientSchema, Session as sessionSchema } from "@envoyos/protocol/Mcp"
import { DropdownMenuItem } from "@envoyos/ui/dropdown-menu"
import { Exit } from "effect"
import { useState } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { RowMenu } from "../../../components/RowMenu.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { closeSession, revokeClient, setClientChanges } from "../atoms/mcp.ts"

type Client = typeof clientSchema.Type

type Session = typeof sessionSchema.Type

function RevokeClient({ client, close }: { client: Client; close: () => void }) {
  const { notify } = useScreen()
  const revoke = useWrite(revokeClient(client.id))

  return (
    <Confirm
      title="Revoke client?"
      action="Revoke client"
      danger
      pending={revoke.pending}
      failure={revoke.message()}
      onCancel={close}
      onConfirm={() =>
        void revoke.submit().then((exit) => {
          if (Exit.isFailure(exit)) return

          notify("Client revoked")
          close()
        })}
    >
      <p>{client.name} loses access and its open sessions close.</p>
    </Confirm>
  )
}

/**
 * Switch whether a client's changes run at once, and revoke a client that still has access.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ClientActions({ client }: { client: Client }) {
  const { notify } = useScreen()
  const [open, setOpen] = useState(false)
  const mode = useWrite(setClientChanges(client.id))

  if (client.revoked) return null

  const next = client.changes === "allow" ? "ask" : "allow"
  const switchMode = () =>
    void mode.submit(next).then((exit) =>
      notify(
        Exit.isFailure(exit)
          ? "Couldn’t update " + client.name + ". Try again."
          : next === "allow"
          ? client.name + " can now make changes"
          : client.name + " now asks before each change"
      )
    )

  return (
    <>
      <RowMenu label={client.name}>
        {client.writes && client.expires > Date.now() && (
          <DropdownMenuItem onSelect={switchMode}>
            {next === "allow" ? "Allow changes" : "Ask before changes"}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => setOpen(true)}>Revoke client</DropdownMenuItem>
      </RowMenu>
      {open && <RevokeClient client={client} close={() => setOpen(false)} />}
    </>
  )
}

function CloseSession({ session, close }: { session: Session; close: () => void }) {
  const { notify } = useScreen()
  const end = useWrite(closeSession(session.id))

  return (
    <Confirm
      title="Close session?"
      action="Close session"
      danger
      pending={end.pending}
      failure={end.message()}
      onCancel={close}
      onConfirm={() =>
        void end.submit().then((exit) => {
          if (Exit.isFailure(exit)) return

          notify("Session closed")
          close()
        })}
    >
      <p>The client must start a new session to continue.</p>
    </Confirm>
  )
}

/**
 * Close a session that is still open.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SessionActions({ session, label }: { session: Session; label: string }) {
  const [open, setOpen] = useState(false)

  if (session.closed) return null

  return (
    <>
      <RowMenu label={label}>
        <DropdownMenuItem onSelect={() => setOpen(true)}>Close session</DropdownMenuItem>
      </RowMenu>
      {open && <CloseSession session={session} close={() => setOpen(false)} />}
    </>
  )
}
