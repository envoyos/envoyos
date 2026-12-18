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
import { Skeleton } from "@envoyos/ui/skeleton"
import { Schema } from "effect"
import { Atom } from "effect/reactivity"
import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize, keyOf, title } from "../../../lib/records.ts"
import { RowActions } from "../../intelligence/components/RowActions.tsx"

const states = {
  unconfigured: "Add a Telegram bot in Services, then check the connection.",
  identity: "The token belongs to a different bot. Review it in Services.",
  callback: "Telegram is sending updates elsewhere. Check the workspace domain and retry after registration.",
  unlinked: "Bot connection verified. Connect a private chat to receive messages.",
  chat: "The chat could not be verified. Connect your private chat again.",
  ready: "Bot connection and private chat verified.",
  unavailable: "Telegram is unavailable. Review the token in Services and retry. Your inbox still works."
}

function DeliveryCheck() {
  const { operator, href } = useScreen()
  const check = useMutation(operator.command("checkTelegram"))
  const test = useMutation(operator.command("testNotification"))
  const response = check.result._tag === "Success" &&
      Schema.is(Schema.Struct({ state: Schema.String, checkedAt: Schema.Int }))(check.result.value)
    ? check.result.value
    : undefined
  const state = response && Object.hasOwn(states, response.state) ? response.state as keyof typeof states : undefined
  const item = test.result._tag === "Success" && Schema.is(Schema.Struct({ id: Schema.String }))(test.result.value)
    ? test.result.value.id
    : undefined
  const submit = () => ({ key: crypto.randomUUID(), value: "", row: {} })
  return (
    <section className="mx-3 @min-[720px]:mx-[22px] mb-4 grid gap-3 rounded-lg border border-hairline p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-[1_1_14rem]">
          <h3 className="font-medium">Telegram</h3>
          <Skeleton loading={check.result.waiting} label="Checking bot and callback">
            <p className="mt-1 min-h-8 text-fg-muted" role="status">
              {check.result._tag === "Failure" ?
                states.unavailable :
                state
                ? states[state]
                : "Check the bot, callback and linked chat without sending a message."}
              {response && !check.result.waiting && (
                <> Checked at {new Date(response.checkedAt).toLocaleTimeString()}.</>
              )}
            </p>
          </Skeleton>
          <a className="underline" href={href("services")}>Bot settings</a>
        </div>
        <Button
          variant="secondary"
          size="sm"
          className="min-w-28"
          loading={check.result.waiting}
          disabled={check.result.waiting}
          onClick={() => check.submit(submit())}
        >
          {check.result._tag === "Failure" || state && state !== "ready" ? "Retry check" : "Check Telegram"}
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-3">
        <div className="min-w-0 flex-[1_1_14rem]">
          <h3 className="font-medium">Test delivery</h3>
          <Skeleton loading={test.result.waiting} label="Creating notification">
            <p className="mt-1 min-h-8 text-fg-muted" role="status">
              {item ?
                (
                  <>
                    Added to your inbox. <a className="underline" href={href("inbox", item)}>Check delivery status</a>
                  </>
                ) :
                test.result._tag === "Failure" ?
                "Couldn’t create the test. Refresh your session and retry." :
                "Sends a sample alert through your current delivery rules. Muted channels stay silent."}
            </p>
          </Skeleton>
        </div>
        <Button
          variant="secondary"
          size="sm"
          className="min-w-40"
          loading={test.result.waiting}
          disabled={test.result.waiting}
          onClick={() => test.submit(submit())}
        >
          {test.result._tag === "Failure" ? "Retry test" : "Send test notification"}
        </Button>
      </div>
    </section>
  )
}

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
      <div className="flex flex-wrap justify-between items-center gap-3 px-3 py-4 @min-[720px]:px-[22px]">
        <div className="grid gap-1">
          <h2 className="font-medium">Delivery channels</h2>
          <a
            className="text-xs text-fg-muted hover:text-ink hover:underline"
            href={href("settings") + "&area=delivery"}
          >
            Manage delivery rules
          </a>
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
                We’ll check the bot and its callback before creating a link. Open it in your own private chat. Pressing
                Start replaces the previous chat for every app.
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
                    <p>After pressing Start, close this dialog and choose Check Telegram to verify the chat.</p>
                  </div>
                ) :
                (
                  <>
                    <Button
                      loading={result.waiting}
                      disabled={result.waiting}
                      onClick={() => submit({ key: crypto.randomUUID(), value: "", row: {} })}
                    >
                      Create private link
                    </Button>
                    {result._tag === "Success" && !result.waiting && (
                      <p role="alert">No pairing link returned. Try again.</p>
                    )}
                    {result._tag === "Failure" && (
                      <p role="alert">Check Telegram and refresh your owner session, then retry.</p>
                    )}
                  </>
                )}
            </DialogBody>
          </DialogContent>
        </Dialog>
      </div>
      <DeliveryCheck />
      <div className="mx-3 @min-[720px]:mx-[22px] rounded-lg border border-hairline divide-y divide-hairline">
        {rows.map((row) => (
          <article key={keyOf(row)} className="flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-0 flex-[1_1_14rem]">
              <h3 className="font-medium wrap-anywhere">{title(row)}</h3>
              <p className="mt-1 text-xs text-fg-muted">{humanize(String(row.kind ?? ""))}</p>
            </div>
            <Status
              row={{
                status: row.disabled
                  ? "Disabled"
                  : row.verified != null
                  ? "Verified"
                  : row.kind === "telegram"
                  ? "Reconnect"
                  : "Pending verification"
              }}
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
