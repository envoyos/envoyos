/**
 * Alerts in a private Telegram chat: connect the chat, check the bot and turn it off.
 * @stability unstable
 * @since 0.0.1
 */
import { Alert } from "@envoyos/ui/alert"
import { Button, buttonVariants } from "@envoyos/ui/button"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import { DropdownMenuItem } from "@envoyos/ui/dropdown-menu"
import { useFormat } from "@envoyos/ui/format-provider"
import { SendIcon } from "@envoyos/ui/icons"
import { SettingsRow } from "@envoyos/ui/settings-list"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { checkTelegram, inviteTelegram } from "../atoms/channels.ts"
import type { Channel } from "../model/channel.ts"
import { ChannelRow } from "./ChannelRow.tsx"

const states = {
  unconfigured: "Add a Telegram bot in Services first.",
  identity: "The saved token belongs to another bot. Check it in Services.",
  callback: "Telegram sends updates to another address. Check your web address, then try again.",
  unlinked: "The bot works. Connect a private chat to get messages.",
  chat: "The chat did not answer. Connect it again.",
  ready: "The bot and your chat both work.",
  unavailable: "Telegram is not answering. Check the bot in Services, then try again."
}

const isState = (state: string): state is keyof typeof states => Object.hasOwn(states, state)

function ConnectTelegram({ close }: { close: () => void }) {
  const { href } = useScreen()
  const format = useFormat()
  const link = useWrite(inviteTelegram)
  const check = useWrite(checkTelegram)

  const invite = link.result._tag === "Success" ? link.result.value : undefined
  const checked = check.result._tag === "Success" && isState(check.result.value.state)
    ? check.result.value.state
    : undefined

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent className="sm:w-[420px]">
        <DialogHeader>
          <DialogTitle>Connect Telegram</DialogTitle>
          <DialogDescription>
            {invite
              ? "Open the link and press Start before " + format.time(invite.expires) + ". Keep it to yourself."
              : "You get a private link to your bot. A chat you connected before is replaced."}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-3 text-[13px] empty:hidden">
          {link.result._tag === "Failure" && !link.pending && (
            <Alert announce tone="danger">
              Couldn’t make the link. Check that the bot is set up in{" "}
              <a className="underline" href={href("services")}>
                Services
              </a>, sign in again if you were away, then retry.
            </Alert>
          )}
          {checked && (
            <Alert announce tone={checked === "ready" ? "success" : "warning"}>
              {checked === "unlinked"
                ? "Telegram has not seen Start yet. Press it, then check again."
                : states[checked]}
            </Alert>
          )}
          {check.result._tag === "Failure" && !check.pending && (
            <Alert announce tone="danger">{states.unavailable}</Alert>
          )}
        </DialogBody>
        <DialogFooter>
          {!invite ?
            (
              <>
                <DialogClose size="md">Cancel</DialogClose>
                <Button loading={link.pending} disabled={link.pending} onClick={() => void link.submit()}>
                  Create private link
                </Button>
              </>
            ) :
            checked === "ready" ?
            <Button onClick={close}>Done</Button> :
            (
              <>
                <Button
                  variant="secondary"
                  loading={check.pending}
                  disabled={check.pending}
                  onClick={() => void check.submit()}
                >
                  I pressed Start
                </Button>
                <a className={buttonVariants()} href={invite.url} target="_blank" rel="noreferrer">Open Telegram</a>
              </>
            )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * The Telegram row. `channel` is missing until a private chat was connected.
 * @internal
 */
export function TelegramChannel({ channel }: { channel: Channel | undefined }) {
  const format = useFormat()
  const [connecting, connect] = useState(false)
  const check = useWrite(checkTelegram)

  const answer = check.result._tag === "Success" ? check.result.value : undefined
  const detail = check.pending ?
    "Checking…" :
    check.result._tag === "Failure" ?
    states.unavailable :
    answer && isState(answer.state) ?
    states[answer.state] + " Checked at " + format.time(answer.checkedAt) + "." :
    undefined
  const spoken = detail && <span role="status">{detail}</span>

  return (
    <>
      {channel ?
        (
          <ChannelRow
            channel={channel}
            detail={spoken}
            actions={
              <>
                <DropdownMenuItem onSelect={() => void check.submit()}>Check connection</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => connect(true)}>Connect another chat</DropdownMenuItem>
              </>
            }
          />
        ) :
        (
          <SettingsRow icon={<SendIcon />} title="Telegram" hint="A private chat with your own bot">
            <Button variant="secondary" aria-label="Connect Telegram" onClick={() => connect(true)}>Connect</Button>
          </SettingsRow>
        )}
      {connecting && <ConnectTelegram close={() => connect(false)} />}
    </>
  )
}
