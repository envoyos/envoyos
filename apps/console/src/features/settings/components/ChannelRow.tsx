/**
 * One place alerts go besides the inbox: its name, its state and what the owner can do about it.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { DropdownMenuItem } from "@envoyos/ui/dropdown-menu"
import { useFormat } from "@envoyos/ui/format-provider"
import { MailIcon, MessageCircleIcon, SendIcon, SmartphoneIcon } from "@envoyos/ui/icons"
import { SettingsRow } from "@envoyos/ui/settings-list"
import { type ReactNode, useState } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { RowMenu } from "../../../components/RowMenu.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { disableChannel } from "../atoms/channels.ts"
import type { Channel } from "../model/channel.ts"
import { channelLabel } from "../model/schedule.ts"
import { channelActions } from "../model/settingsActions.ts"
import { VerifyChannel } from "./EmailChannel.tsx"

/**
 * The icon of each channel kind.
 * @internal
 */
export const channelIcons = { email: MailIcon, telegram: SendIcon, push: SmartphoneIcon, sms: MessageCircleIcon }

// A push device names the site it registered from, such as Home, since one browser can hold one per site.
function PushDetail({ channel }: { channel: Channel }) {
  const format = useFormat()
  const site = URL.parse(channel.origin ?? "")?.host

  return <>Push{site && " from " + site}, added {format.date(channel.created)}</>
}

function stateOf(channel: Channel) {
  if (channel.disabled !== null) return "Off"
  if (channel.verified !== null) return "Connected"

  return channel.kind === "telegram" ? "Needs reconnecting" : "Waiting for code"
}

function DisableChannel({ channel, close }: { channel: Channel; close: () => void }) {
  const { notify } = useScreen()
  const disable = useWrite(disableChannel(channel.id))

  const action = channelActions.disable

  return (
    <Confirm
      title={"Turn off " + channel.label + "?"}
      action={action.label}
      danger={action.danger}
      pending={disable.pending}
      failure={disable.result._tag === "Failure" && !disable.pending
        ? failureMessage(disable.result) ?? "Couldn’t turn off the channel. Check your connection and try again."
        : undefined}
      onCancel={close}
      onConfirm={() =>
        void disable.submit().then((exit) => {
          if (exit._tag !== "Success") return

          notify(action.receipt)
          close()
        })}
    >
      <p>Alerts stop going here. Your inbox still gets them. To turn it on again, add the channel again.</p>
    </Confirm>
  )
}

/**
 * A delivery channel. `actions` are more menu items and `detail` replaces the line under its name.
 * @internal
 */
export function ChannelRow({ channel, actions, detail }: {
  channel: Channel
  actions?: ReactNode
  detail?: ReactNode
}) {
  const [confirming, confirm] = useState(false)
  const [verifying, verify] = useState(false)

  const Icon = channelIcons[channel.kind]
  const kind = channelLabel(channel.kind)
  const push = channel.kind === "push"

  return (
    <SettingsRow
      className="flex-nowrap"
      icon={<Icon />}
      title={<span className="wrap-anywhere">{push ? channel.label : kind}</span>}
      hint={detail ?? (push ? <PushDetail channel={channel} /> : channel.label === kind ? undefined : channel.label)}
    >
      {channelActions.verify.available(channel)
        ? <Button variant="secondary" onClick={() => verify(true)}>{channelActions.verify.label}</Button>
        : <StatusValue name={stateOf(channel)} {...channel.disabled !== null && { kind: "paused" }} />}
      {channelActions.disable.available(channel) && (
        <RowMenu label={channel.label}>
          {actions}
          <DropdownMenuItem onSelect={() => confirm(true)}>{channelActions.disable.label}</DropdownMenuItem>
        </RowMenu>
      )}
      {verifying && <VerifyChannel channel={channel} close={() => verify(false)} />}
      {confirming && <DisableChannel channel={channel} close={() => confirm(false)} />}
    </SettingsRow>
  )
}
