/**
 * Inspect notification channels, delivery rules and test results.
 * @stability unstable
 * @since 0.0.1
 */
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
import { useFormat } from "@envoyos/ui/format-provider"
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
import { useState } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { PageColumn, PageHeader } from "../../../components/PageHeader.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { channelsAtom, checkTelegram, disableChannel, inviteTelegram, testNotification } from "../atoms/channels.ts"
import { preferencesAtom } from "../atoms/delivery.ts"
import { DeliveryRule } from "../components/DeliveryRule.tsx"
import { AddEmailChannel, VerifyChannel } from "../components/EmailChannel.tsx"
import { NotificationsSkeleton } from "../components/SettingsSkeleton.tsx"
import { type Channel, verifiedKinds } from "../model/channel.ts"
import type { Preference } from "../model/deliveryRuleForm.ts"
import { channelLabel } from "../model/schedule.ts"
import { channelActions } from "../model/settingsActions.ts"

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
  const { href } = useScreen()
  const format = useFormat()
  const check = useWrite(checkTelegram)
  const test = useWrite(testNotification)

  const response = check.result._tag === "Success" ? check.result.value : undefined
  const state = response && Object.hasOwn(states, response.state) ? response.state as keyof typeof states : undefined
  const item = test.result._tag === "Success" ? test.result.value.id : undefined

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
              {response && !check.result.waiting && <> Checked at {format.time(response.checkedAt)}.</>}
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
            onClick={() => void check.submit()}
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
                failureMessage(test.result) ?? "Couldn’t create the test. Try again." :
                "Send a sample alert using your delivery rules. Muted channels stay silent."}
            </p>
          </Skeleton>
        </div>
        <Button
          variant="secondary"
          size="sm"
          className="min-w-40"
          loading={test.result.waiting}
          disabled={test.result.waiting}
          onClick={() => void test.submit()}
        >
          {test.result._tag === "Failure" ? "Retry test" : "Send test notification"}
        </Button>
      </div>
    </section>
  )
}

function ChannelIcon({ kind }: { kind: Channel["kind"] }) {
  const Icon = kind === "email" ? MailIcon : kind === "telegram" ? SendIcon : MessageCircleIcon

  return <Icon size={18} />
}

function DisableChannel({ channel, close }: { channel: Channel; close: () => void }) {
  const { notify } = useScreen()
  const disable = useWrite(disableChannel(channel.id))

  const action = channelActions.disable

  return (
    <Confirm
      title={action.label + "?"}
      action={action.label}
      danger={action.danger}
      pending={disable.pending}
      failure={disable.result._tag === "Failure" && !disable.pending
        ? failureMessage(disable.result) ?? "Couldn’t disable the channel. Check your connection and try again."
        : undefined}
      onCancel={close}
      onConfirm={() =>
        void disable.submit().then((exit) => {
          if (exit._tag !== "Success") return

          notify(action.receipt)
          close()
        })}
    >
      <p className="wrap-anywhere">{channel.label}</p>
      <p>Alerts stop going to this channel. Your inbox still receives them.</p>
    </Confirm>
  )
}

function ChannelRow({ channel }: { channel: Channel }) {
  const [confirming, confirm] = useState(false)
  const [verifying, verify] = useState(false)

  return (
    <article className="flex flex-wrap items-center gap-3 p-4">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-sky-500/10 text-sky-700 dark:text-sky-300">
        <ChannelIcon kind={channel.kind} />
      </span>
      <div className="min-w-0 flex-[1_1_7rem]">
        <h3 className="font-medium wrap-anywhere">{channel.label}</h3>
        <p className="mt-1 text-xs text-fg-muted">{channelLabel(channel.kind)}</p>
      </div>
      <Status
        row={{
          status: channel.disabled !== null
            ? "Disabled"
            : channel.verified !== null
            ? "Verified"
            : channel.kind === "telegram"
            ? "Reconnect"
            : "Pending verification"
        }}
      />
      {channelActions.verify.available(channel) && (
        <Button variant="secondary" size="sm" onClick={() => verify(true)}>{channelActions.verify.label}</Button>
      )}
      {channelActions.disable.available(channel) && (
        <Button variant="ghost" size="sm" onClick={() => confirm(true)}>{channelActions.disable.label}</Button>
      )}
      {verifying && <VerifyChannel channel={channel} close={() => verify(false)} />}
      {confirming && <DisableChannel channel={channel} close={() => confirm(false)} />}
    </article>
  )
}

function ConnectTelegram() {
  const { result, submit, reset } = useWrite(inviteTelegram)
  const format = useFormat()

  const invite = result._tag === "Success" ? result.value : undefined

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) reset()
      }}
    >
      <DialogTrigger render={<Button variant="secondary" />}>
        <SendIcon size={15} />Connect Telegram
      </DialogTrigger>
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
                <p>Press Start before {format.time(invite.expires)}. Keep this link private.</p>
                <a className="text-accent underline" href={invite.url} target="_blank" rel="noreferrer">
                  Open Telegram
                </a>
                <p>After pressing Start, close this dialog and choose Check Telegram to verify the chat.</p>
              </div>
            ) :
            (
              <>
                <Button loading={result.waiting} disabled={result.waiting} onClick={() => void submit()}>
                  Create private link
                </Button>
                {result._tag === "Failure" && !result.waiting && (
                  <p role="alert">Check Telegram and refresh your owner session, then retry.</p>
                )}
              </>
            )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}

/**
 * The delivery channels, with the Inbox first, and the rules that route alerts to them.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function NotificationsScreen() {
  const { href } = useScreen()

  return (
    <QueryState atom={channelsAtom} name="delivery channels" pending={<NotificationsSkeleton />}>
      {(channels) => (
        <PageColumn kind="panels" className="grid gap-6 pb-16">
          <section className="grid gap-3">
            <PageHeader
              title="Delivery channels"
              actions={
                <>
                  <AddEmailChannel />
                  <ConnectTelegram />
                </>
              }
            />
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
              {channels.map((channel) => <ChannelRow key={channel.id} channel={channel} />)}
              {!channels.length && (
                <p className="p-4 text-fg-muted">
                  Inbox still receives alerts. Connect a channel to receive copies outside Console.
                </p>
              )}
            </div>
          </section>
          <DeliverySummary verified={verifiedKinds(channels)} />
          <DeliveryCheck />
        </PageColumn>
      )}
    </QueryState>
  )
}

function SummaryCards({ preference, verified, edit }: {
  preference: Preference["rule"] | undefined
  verified: ReadonlySet<string>
  edit: () => void
}) {
  const format = useFormat()

  const quiet = preference?.quiet
  const missing = preference?.channels.filter((channel) => !verified.has(channel)) ?? []

  return (
    <div className="grid divide-y divide-hairline rounded-xl border border-hairline @min-[660px]:grid-cols-2 @min-[660px]:divide-x @min-[660px]:divide-y-0">
      <div className="grid content-start gap-2 p-4">
        <h3 className="flex items-center gap-2 text-xs text-fg-muted">
          <BellIcon size={15} className="text-accent" />Default channels
        </h3>
        <p className="font-medium">{["Inbox", ...preference?.channels.map(channelLabel) ?? []].join(", ")}</p>
        <p className="text-xs text-fg-muted">
          {missing.length === 0
            ? "Only verified channels can receive copies."
            : (
              <span className="text-warning-fg">
                Connect {missing.map(channelLabel).join(", ")} to receive alerts there.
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
            onClick={edit}
          >
            Edit
          </button>
        </h3>
        <p className="font-medium tabular-nums">
          {quiet ? format.clock(quiet.start) + " to " + format.clock(quiet.end) + " " + preference?.timezone : "Off"}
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
  )
}

function DeliverySummary({ verified }: { verified: ReadonlySet<string> }) {
  const { href } = useScreen()
  const [editing, edit] = useState<{ defaults: Preference | undefined; saved: ReadonlyArray<Preference> }>()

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
      <QueryState
        atom={preferencesAtom}
        name="delivery rules"
        pending={
          <Skeleton loading label="Loading delivery rules">
            <SummaryCards preference={undefined} verified={verified} edit={() => undefined} />
          </Skeleton>
        }
      >
        {(saved) => {
          const defaults = saved.find((row) => row.app === "*" && row.category === "*")

          return (
            <SummaryCards
              preference={defaults?.rule ?? undefined}
              verified={verified}
              edit={() => edit({ defaults, saved })}
            />
          )
        }}
      </QueryState>
      {editing && (
        <DeliveryRule
          quiet
          apps={new Map([["*", "All applications"]])}
          initial={editing.defaults}
          verified={verified}
          existing={editing.saved}
          close={() => edit(undefined)}
        />
      )}
    </section>
  )
}
