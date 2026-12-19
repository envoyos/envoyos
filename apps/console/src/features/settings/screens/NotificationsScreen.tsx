/**
 * Inspect notification channels, delivery rules and test results.
 * @stability unstable
 * @since 0.0.1
 */
import { rule } from "@envoyos/protocol/Notifications"
import { useMutation, useQuery } from "@envoyos/react/Requests"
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
import {
  ArrowRightIcon,
  BellIcon,
  BotIcon,
  InboxIcon,
  MailIcon,
  MessageCircleIcon,
  MoonIcon,
  SendIcon,
  TestTubeIcon
} from "@envoyos/ui/icons"
import { Skeleton } from "@envoyos/ui/skeleton"
import { Schema } from "effect"
import { Atom } from "effect/reactivity"
import { useState } from "react"

import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize, keyOf, title } from "../../../lib/records.ts"
import { RowActions } from "../../intelligence/components/RowActions.tsx"
import { DeliveryRule, time } from "../components/DeliveryRule.tsx"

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
    <section className="grid gap-4 text-xs @min-[660px]:grid-cols-2">
      <div className="grid content-between gap-4 rounded-xl border border-hairline bg-panel/40 p-4">
        <div>
          <h3 className="flex gap-2 items-center text-[13px] font-medium">
            <BotIcon size={17} className="text-fg-muted" />Telegram bot
          </h3>
          <Skeleton loading={check.result.waiting} label="Checking bot and callback">
            <p className="mt-2 leading-5 text-fg-muted" role="status">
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
        </div>
        <div className="flex flex-wrap gap-4 items-center">
          <a className="text-fg-muted hover:text-ink hover:underline" href={href("services")}>Bot settings</a>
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
      </div>
      <div className="grid content-between justify-items-start gap-4 rounded-xl border border-hairline bg-panel/40 p-4">
        <div>
          <h3 className="flex gap-2 items-center text-[13px] font-medium">
            <TestTubeIcon size={17} className="text-fg-muted" />Test delivery
          </h3>
          <Skeleton loading={test.result.waiting} label="Creating notification">
            <p className="mt-2 leading-5 text-fg-muted" role="status">
              {item ?
                (
                  <>
                    Added to your inbox. <a className="underline" href={href("inbox", item)}>View in inbox</a>
                  </>
                ) :
                test.result._tag === "Failure" ?
                "Couldn’t create the test. Refresh your session and retry." :
                operator.preview
                ? "Add a sample alert to the preview inbox. No messages leave this tab."
                : "Send a sample alert using your delivery rules. Muted channels stay silent."}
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
    <section className="mx-auto grid max-w-4xl gap-6 px-4 pt-6 pb-20 @min-[720px]:px-8 @min-[720px]:pt-9">
      <section className="grid gap-3">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-medium text-ink">Delivery channels</h2>
          <Dialog
            onOpenChange={(open) => {
              if (!open) command.registry.set(command.atom, Atom.Reset)
            }}
          >
            <DialogTrigger render={<Button variant="secondary" />}>
              <SendIcon size={15} />Connect Telegram
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Connect Telegram</DialogTitle>
                <DialogDescription>
                  We’ll check the bot and its callback before creating a link. Open it in your own private chat.
                  Pressing Start replaces the previous chat for every app.
                </DialogDescription>
              </DialogHeader>
              <DialogBody>
                {operator.preview ?
                  <p>Pairing requires a live Telegram bot. You can test delivery in the preview inbox.</p> :
                  invite ?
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
        </header>
        <div className="rounded-xl border border-hairline divide-y divide-hairline">
          <a href={href("inbox")} className="focus-ring flex items-center gap-3 rounded-t-xl p-4 hover:bg-hover">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent-solid/10 text-accent">
              <InboxIcon size={18} />
            </span>
            <span className="grid flex-1 gap-1 font-medium">
              Inbox<span className="text-xs font-normal text-fg-muted">
                Every alert appears here, even during quiet hours.
              </span>
            </span>
            <ArrowRightIcon size={16} className="text-fg-muted" />
          </a>
          {rows.map((row) => {
            const Icon = row.kind === "email" ? MailIcon : row.kind === "telegram" ? SendIcon : MessageCircleIcon

            return (
              <article key={keyOf(row)} className="flex flex-wrap items-center gap-3 p-4">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-sky-500/10 text-sky-700 dark:text-sky-300">
                  <Icon size={18} />
                </span>
                <div className="min-w-0 flex-[1_1_7rem]">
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
            )
          })}
          {!rows.length && (
            <p className="p-4 text-fg-muted">
              Inbox still receives alerts. Connect a channel to receive copies outside Console.
            </p>
          )}
        </div>
      </section>
      <DeliverySummary />
      <DeliveryCheck />
    </section>
  )
}

function DeliverySummary() {
  const { operator, view, href, rows } = useScreen()
  const [editing, edit] = useState(false)
  const { result, refresh } = useQuery(
    operator.list({ ...view, page: "settings", area: "delivery", id: "", before: "" })
  )

  const defaults = result._tag === "Success"
    ? result.value.find((row) => row.app === "*" && row.category === "*")
    : undefined
  const preference = Schema.is(rule)(defaults?.preference) ? defaults.preference : undefined
  const quiet = preference?.quiet
  const verified = new Set(rows.filter((row) => row.verified != null && !row.disabled).map((row) => String(row.kind)))
  const missing = preference?.channels.filter((channel) => !verified.has(channel)) ?? []

  return (
    <section className="grid gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-ink">Delivery rules</h2>
        <a
          className="focus-ring flex items-center gap-1 text-xs text-fg-muted hover:text-ink"
          href={href("settings") + "&area=delivery"}
        >
          Manage delivery rules <ArrowRightIcon size={14} />
        </a>
      </div>
      {result._tag === "Failure" ?
        (
          <div role="alert">
            Couldn’t load rules. <Button onClick={refresh} variant="secondary">Retry</Button>
          </div>
        ) :
        (
          <Skeleton loading={result._tag === "Initial"} label="Loading delivery rules">
            <div className="grid divide-y divide-hairline rounded-xl border border-hairline @min-[660px]:grid-cols-2 @min-[660px]:divide-x @min-[660px]:divide-y-0">
              <div className="grid content-start gap-2 p-4">
                <h3 className="flex items-center gap-2 text-xs text-fg-muted">
                  <BellIcon size={15} className="text-accent" />Default channels
                </h3>
                <p className="font-medium">
                  {["Inbox", ...preference?.channels.map((kind) => kind === "sms" ? "SMS" : humanize(kind)) ?? []].join(
                    ", "
                  )}
                </p>
                <p className="text-xs text-fg-muted">
                  {missing.length === 0
                    ? "Only verified channels can receive copies."
                    : (
                      <span className="text-warning-fg">
                        Connect {missing.map(humanize).join(", ")} to receive alerts there.
                      </span>
                    )}
                </p>
              </div>
              <div className="grid content-start gap-2 p-4">
                <h3 className="flex items-center gap-2 text-xs text-fg-muted">
                  <MoonIcon size={15} className="text-accent" />Quiet hours
                  <button
                    className="focus-ring ml-auto text-fg hover:underline"
                    aria-label="Edit quiet hours"
                    type="button"
                    onClick={() => edit(true)}
                  >
                    Edit
                  </button>
                </h3>
                <p className="font-medium tabular-nums">
                  {quiet ? time(quiet.start) + " to " + time(quiet.end) + " " + preference?.timezone : "Off"}
                </p>
                <p className="text-xs text-fg-muted">
                  {quiet
                    ? preference?.urgentBypass
                      ? "Urgent alerts can still reach you."
                      : "Alerts wait until quiet hours end."
                    : "Alerts can arrive at any time."}
                </p>
              </div>
            </div>
          </Skeleton>
        )}
      {editing && (
        <DeliveryRule
          quiet
          apps={new Map([["*", "All applications"]])}
          initial={defaults}
          verified={verified}
          close={() => edit(false)}
        />
      )}
    </section>
  )
}
