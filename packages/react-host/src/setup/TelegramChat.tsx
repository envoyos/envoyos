/**
 * One row that links the owner's Telegram chat to the running bot, waits for it, and then sends a test message.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh } from "@effect/atom-react"
import type { TelegramState } from "@envoyos/protocol/Setup"
import { Button } from "@envoyos/ui/button"
import { ArrowUpRight, CheckIcon } from "@envoyos/ui/icons"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { SettingsRow } from "@envoyos/ui/settings-list"
import { Exit } from "effect"
import { useEffect, useState } from "react"

import { linkTelegram, setupAtom, telegramAtom, testTelegram } from "./SetupAtoms.ts"
import { useRepeatedRead, useSetupWrite } from "./SetupRequests.ts"

/**
 * `bot` is the running bot. The link opens in a new tab, and the row notices on its own when the owner pressed Start.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TelegramChat({ bot }: { readonly bot: typeof TelegramState.Type }) {
  const link = useSetupWrite(linkTelegram)
  const test = useSetupWrite(testTelegram)
  const refresh = useAtomRefresh(setupAtom)
  const [url, setUrl] = useState("")
  const [sent, setSent] = useState(false)
  const { value } = useRepeatedRead(telegramAtom, (state) => !!url && !state?.linked)
  // An answer from before this link was made may belong to another bot.
  const linked = bot.linked || !!url && value?.linked === true
  const waiting = !!url && !linked

  useEffect(() => {
    if (linked && !bot.linked) refresh()
  }, [bot.linked, linked, refresh])

  // Browsers block a tab that opens after a request, so the tab opens on the press and gets its address later.
  const open = () => {
    const tab = window.open("", "_blank")

    return link.submit().then((exit) => {
      if (Exit.isFailure(exit)) return tab?.close()

      setUrl(exit.value.url)
      if (tab) {
        tab.opener = null
        tab.location.replace(exit.value.url)
      }
    })
  }

  const hint = link.refusal?.text ?? test.refusal?.text ??
    (linked ? "@" + bot.username : waiting ? "Press Start in Telegram. This page notices." : "@" + bot.username)

  return (
    <SettingsRow
      icon={<ProviderMark provider="telegram" />}
      title={linked ? "Your chat is linked" : "Link your chat"}
      hint={
        <span role="status" className={link.refusal || test.refusal ? "text-danger-fg" : undefined}>
          {hint}
        </span>
      }
    >
      {linked
        ? (
          <Button
            type="button"
            variant="secondary"
            size="lg"
            loading={test.pending}
            onClick={() => {
              setSent(false)
              void test.submit().then((exit) => setSent(Exit.isSuccess(exit)))
            }}
          >
            {sent
              ? (
                <>
                  <CheckIcon aria-hidden="true" />Sent
                </>
              )
              : "Send test message"}
          </Button>
        )
        : waiting
        ? (
          <Button
            variant="secondary"
            size="lg"
            className="gap-1 [&_svg]:size-3.5"
            render={<a href={url} target="_blank" rel="noreferrer" />}
          >
            Open again<ArrowUpRight aria-hidden="true" />
          </Button>
        )
        : (
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="gap-1 [&_svg]:size-3.5"
            loading={link.pending}
            onClick={() => void open()}
          >
            Open Telegram<ArrowUpRight aria-hidden="true" />
          </Button>
        )}
    </SettingsRow>
  )
}
