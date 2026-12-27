/**
 * The places alerts can go. The inbox always gets them.
 * @stability unstable
 * @since 0.0.1
 */
import { origins } from "@envoyos/react/Branding"
import { Button, buttonVariants } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { InboxIcon, MailIcon, SmartphoneIcon } from "@envoyos/ui/icons"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { useRouterState } from "@tanstack/react-router"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { testNotification } from "../atoms/channels.ts"
import type { Channel } from "../model/channel.ts"
import { ChannelRow } from "./ChannelRow.tsx"
import { AddEmailChannel } from "./EmailChannel.tsx"
import { TelegramChannel } from "./TelegramChannel.tsx"

function Inbox() {
  const { href } = useScreen()
  const test = useWrite(testNotification)

  const item = test.result._tag === "Success" ? test.result.value.id : undefined

  return (
    <SettingsRow
      icon={<InboxIcon />}
      title="Inbox"
      hint={
        <span role="status">
          {item ?
            (
              <>
                Test alert sent. <a className="underline" href={href("inbox", item)}>View in inbox</a>
              </>
            ) :
            test.result._tag === "Failure" && !test.pending ?
            failureMessage(test.result) ?? "Couldn’t send the test. Try again." :
            "Gets every alert, always"}
        </span>
      }
    >
      <Button
        variant="secondary"
        loading={test.pending}
        disabled={test.pending}
        onClick={() => void test.submit()}
      >
        Send a test
      </Button>
    </SettingsRow>
  )
}

/**
 * The inbox, Telegram, every email address, phone number and push device, each with its state and one action.
 * `?add=email` opens the email dialog.
 * @internal
 */
export function DeliveryChannels({ channels }: { channels: ReadonlyArray<Channel> }) {
  const requested = useRouterState({
    select: (state) => new URLSearchParams(state.location.searchStr).get("add") === "email"
  })
  const [adding, add] = useState(requested)

  const on = channels.filter((channel) => channel.disabled === null)
  const off = channels.filter((channel) => channel.disabled !== null)
  const of = (kind: Channel["kind"]) => on.filter((channel) => channel.kind === kind)
  const emails = of("email")

  return (
    <div className="grid min-w-0 gap-2.5">
      <SettingsList title="Where alerts go">
        <Inbox />
        <TelegramChannel channel={of("telegram")[0]} />
        {emails.map((channel) => <ChannelRow key={channel.id} channel={channel} />)}
        <SettingsRow
          icon={<MailIcon />}
          title={emails.length ? "Another email address" : "Email"}
          hint={emails.length ? undefined : "Alerts and summaries by mail"}
        >
          <Button variant="secondary" onClick={() => add(true)}>Add email</Button>
        </SettingsRow>
        {of("sms").map((channel) => <ChannelRow key={channel.id} channel={channel} />)}
        {of("push").map((channel) => <ChannelRow key={channel.id} channel={channel} />)}
        <SettingsRow
          icon={<SmartphoneIcon />}
          title={of("push").length ? "Push on another device" : "Push on this device"}
          hint="Turn it on in Home, under Personalization"
        >
          <a className={buttonVariants({ variant: "secondary" })} href={origins("app").home}>Open Home</a>
        </SettingsRow>
      </SettingsList>
      {off.length > 0 && (
        <Disclosure label="Turned off" trailing={off.length} className="px-1">
          <SettingsList>{off.map((channel) => <ChannelRow key={channel.id} channel={channel} />)}</SettingsList>
        </Disclosure>
      )}
      {adding && <AddEmailChannel close={() => add(false)} />}
    </div>
  )
}
