/**
 * One delivery channel row: its kind, status and the verify and disable actions it allows.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { MailIcon, MessageCircleIcon, SendIcon, SmartphoneIcon } from "@envoyos/ui/icons"
import { useState } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { disableChannel } from "../atoms/channels.ts"
import type { Channel } from "../model/channel.ts"
import { channelLabel } from "../model/schedule.ts"
import { channelActions } from "../model/settingsActions.ts"
import { VerifyChannel } from "./EmailChannel.tsx"

function ChannelIcon({ kind }: { kind: Channel["kind"] }) {
  const Icon = kind === "email"
    ? MailIcon
    : kind === "telegram"
    ? SendIcon
    : kind === "push"
    ? SmartphoneIcon
    : MessageCircleIcon

  return <Icon size={18} />
}

// A push device names the site it registered from, such as Home, since one browser can hold one per site.
function ChannelDetail({ channel }: { channel: Channel }) {
  const format = useFormat()
  const site = channel.kind === "push" ? URL.parse(channel.origin ?? "")?.host : undefined

  return (
    <p className="mt-1 text-xs text-fg-muted">
      {site ? "Push from " + site + ", added " + format.date(channel.created) : channelLabel(channel.kind)}
    </p>
  )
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

/**
 * One channel, with the actions its state allows.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ChannelRow({ channel }: { channel: Channel }) {
  const [confirming, confirm] = useState(false)
  const [verifying, verify] = useState(false)

  return (
    <article className="flex flex-wrap items-center gap-3 p-4">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-sky-500/10 text-sky-700 dark:text-sky-300">
        <ChannelIcon kind={channel.kind} />
      </span>
      <div className="min-w-0 flex-[1_1_7rem]">
        <h3 className="font-medium wrap-anywhere">{channel.label}</h3>
        <ChannelDetail channel={channel} />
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
