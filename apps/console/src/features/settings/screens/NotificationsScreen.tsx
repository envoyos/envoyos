import { useMutation } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@envoyos/ui/dialog"
import { Schema } from "effect"
import { Atom } from "effect/reactivity"
import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { keyOf, title } from "../../../lib/records.ts"
import { RowActions } from "../../intelligence/components/RowActions.tsx"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function NotificationsScreen() {
  const { operator, rows, href } = useScreen()
  const command = operator.command("inviteTelegram")
  const { result, submit } = useMutation(command)
  const invite =
    result._tag === "Success" && Schema.is(Schema.Struct({ url: Schema.String, expires: Schema.Int }))(result.value)
      ? result.value
      : undefined
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap justify-between items-center gap-3 px-5 py-4">
        <div className="grid gap-1">
          <h2 className="font-medium">Delivery channels</h2>
          <a className="text-xs text-fg-muted hover:text-ink" href={href("settings")}>Manage delivery rules →</a>
        </div>
        <Dialog
          onOpenChange={(open) => {
            if (!open) command.registry.set(command.atom, Atom.Reset)
          }}
        >
          <DialogTrigger render={<Button variant="secondary" />}>Connect Telegram</DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Connect Telegram</DialogTitle>
              <DialogDescription>
                One private chat receives alerts from workspace and your apps. Connecting a new chat replaces the
                current one. Send /apps to see which commands are available.
              </DialogDescription>
            </DialogHeader>
            <DialogBody>
              {invite ?
                (
                  <div className="space-y-3">
                    <p>Press Start before {new Date(invite.expires).toLocaleTimeString()}. Keep this link private.</p>
                    <a className="text-accent underline" href={invite.url} target="_blank" rel="noreferrer">
                      Open Telegram
                    </a>
                  </div>
                ) :
                (
                  <>
                    <Button
                      disabled={result.waiting}
                      onClick={() => submit({ key: crypto.randomUUID(), value: "", row: {} })}
                    >
                      {result.waiting ? "Creating link…" : "Create private link"}
                    </Button>
                    {result._tag === "Success" && !result.waiting && (
                      <p role="alert">No pairing link returned. Try again.</p>
                    )}
                    {result._tag === "Failure" && (
                      <p role="alert">Check the bot configuration and sign in again to create a link.</p>
                    )}
                  </>
                )}
            </DialogBody>
          </DialogContent>
        </Dialog>
      </div>
      <div className="mx-5 rounded-lg border border-hairline divide-y divide-hairline">
        {rows.map((row) => (
          <article key={keyOf(row)} className="flex items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <h3 className="truncate font-medium">{title(row)}</h3>
              <p className="mt-1 capitalize text-xs text-fg-muted">{String(row.kind ?? "")}</p>
            </div>
            <Status
              row={{ status: row.disabled ? "Disabled" : row.verified != null ? "Verified" : "Pending verification" }}
            />
            <RowActions row={row} />
          </article>
        ))}
        {!rows.length && (
          <p className="p-4 text-fg-muted">
            Inbox still receives alerts. Connect a channel to receive copies outside Console.
          </p>
        )}
      </div>
    </div>
  )
}
