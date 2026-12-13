import { useAtomRefresh, useAtomSet } from "@effect/atom-react/Hooks"
import type { TelegramLink } from "@envoyos/tide-domain/api/TelegramApi"
import { Conflict, Unavailable } from "@envoyos/tide-domain/Errors"
import { Button, buttonVariants } from "@envoyos/tide-ui/button"
import { useHaptics } from "@envoyos/tide-ui/haptics"
import { Spinner } from "@envoyos/tide-ui/spinner"
import { SettingsRow, SettingsSection } from "@envoyos/tide-ui/tide/settings/settings-section"
import { toast } from "@envoyos/tide-ui/toast"
import { format } from "date-fns"
import * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Exit from "effect/Exit"
import { ExternalLinkIcon, MessageCircleIcon, SendIcon, UnlinkIcon } from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useInterval } from "usehooks-ts"
import { appName } from "../../../lib/identity.ts"
import {
  telegramLinkAtom,
  telegramLinkCodeAtom,
  telegramReactivityKey,
  telegramTestAtom,
  unlinkTelegramAtom
} from "../atoms/settings.ts"
import { ConfirmDialog } from "./ConfirmDialog.tsx"
import { Loaded } from "./Loaded.tsx"

const CHAT = <MessageCircleIcon />
const UNLINK = <UnlinkIcon />
const KEYS = [telegramReactivityKey]
// While a link waits to be opened in Telegram, the page asks this often whether the chat is linked yet.
const POLL_MS = 3_000

const NOT_LINKED: TelegramLink | null = null

/** Where the user's messages go: a chat with tide's bot, linked by a one-time link, tested, or unlinked. */
export function TelegramLinkCard() {
  return (
    <SettingsSection title="Connection">
      <Loaded atom={telegramLinkAtom} sample={NOT_LINKED} what="your Telegram link">{renderLink}</Loaded>
    </SettingsSection>
  )
}

function renderLink(link: TelegramLink | null) {
  return <LinkState link={link} />
}

// Linking happens in Telegram: once a link this page made shows up, it says so, once.
function LinkState({ link }: { readonly link: TelegramLink | null }) {
  const waited = useRef(false)
  const haptic = useHaptics()
  const wait = useCallback(() => {
    waited.current = true
  }, [])
  useEffect(() => {
    if (link === null || !waited.current) return
    waited.current = false
    haptic("success")
    toast.success({ title: "Telegram is linked", description: "Send a test to see how messages look." })
  }, [haptic, link])
  return link === null ? <NotLinked onWaiting={wait} /> : <Linked link={link} />
}

function NotLinked({ onWaiting }: { readonly onWaiting: () => void }) {
  const makeCode = useAtomSet(telegramLinkCodeAtom, { mode: "promiseExit" })
  const refresh = useAtomRefresh(telegramLinkAtom)
  const [waiting, setWaiting] = useState<{ readonly url: string; readonly until: Date } | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const link = useCallback(async () => {
    setProblem(null)
    // Opened before the answer, in the press itself, so the browser doesn't block it as a pop-up.
    const tab = window.open("about:blank", "_blank")
    const exit = await makeCode({})
    if (Exit.isSuccess(exit)) {
      if (tab === null) window.location.assign(exit.value.url)
      else tab.location.href = exit.value.url
      setWaiting({ url: exit.value.url, until: DateTime.toDateUtc(exit.value.expiresAt) })
      onWaiting()
      return
    }
    tab?.close()
    setProblem(
      Cause.squash(exit.cause) instanceof Unavailable ?
        `This ${appName} has no Telegram bot set up yet.` :
        "The link wasn't made. Try again in a moment."
    )
  }, [makeCode, onWaiting])

  useInterval(() => {
    if (waiting !== null && waiting.until.getTime() < Date.now()) setWaiting(null)
    else refresh()
  }, waiting === null ? null : POLL_MS)

  return (
    <SettingsRow
      icon={CHAT}
      title={waiting === null ? "Not linked" : "Waiting for Telegram"}
      stack
      description={problem ?? (waiting === null ?
        "Press Start in Telegram to connect." :
        `Press Start in the chat. The link works until ${format(waiting.until, "HH:mm")}.`)}
    >
      {waiting === null ?
        (
          <Button size="sm" onClick={link}>
            <SendIcon aria-hidden="true" />
            Link Telegram
          </Button>
        ) :
        (
          <>
            <Spinner aria-label="Waiting for Telegram" className="size-4 text-icon" />
            <a
              href={waiting.url}
              target="_blank"
              rel="noreferrer"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <ExternalLinkIcon aria-hidden="true" />
              Open again
            </a>
          </>
        )}
    </SettingsRow>
  )
}

function Linked({ link }: { readonly link: TelegramLink }) {
  const test = useAtomSet(telegramTestAtom, { mode: "promiseExit" })
  const unlink = useAtomSet(unlinkTelegramAtom, { mode: "promiseExit" })
  const [unlinking, setUnlinking] = useState(false)
  const askUnlink = useCallback(() => setUnlinking(true), [])

  const sendTest = useCallback(async () => {
    const exit = await test({})
    if (Exit.isSuccess(exit)) {
      return void toast.success({ title: "Sent", description: `Look in your chat with ${appName}.` })
    }
    const error = Cause.squash(exit.cause)
    toast.error({
      title: "The test wasn't sent",
      description: error instanceof Conflict ?
        "The chat isn't linked any more. Link it again." :
        error instanceof Unavailable ?
        "Telegram didn't answer. Try again in a moment." :
        "Try again in a moment."
    })
  }, [test])

  const confirmUnlink = useCallback(async () => {
    const exit = await unlink({ reactivityKeys: KEYS })
    if (Exit.isSuccess(exit)) toast.success({ title: "Telegram is unlinked" })
    else toast.error({ title: "Telegram is still linked", description: "Try again in a moment." })
  }, [unlink])

  const linkedOn = useMemo(() => format(DateTime.toDateUtc(link.linkedAt), "d MMMM yyyy"), [link.linkedAt])
  return (
    <SettingsRow
      icon={CHAT}
      title={link.name === null ? "Linked" : `Linked to ${link.name}`}
      stack
      description={`Since ${linkedOn}.`}
    >
      <Button variant="outline" size="sm" onClick={sendTest}>
        <SendIcon aria-hidden="true" />
        Send a test
      </Button>
      <Button variant="ghost" size="sm" onClick={askUnlink} className="text-danger-fg">Unlink</Button>
      <ConfirmDialog
        open={unlinking}
        onOpenChange={setUnlinking}
        icon={UNLINK}
        title="Unlink Telegram?"
        description="This disconnects Telegram for workspace and all apps. Scheduled drafts stay in place."
        action="Unlink"
        cancel="Keep it"
        onConfirm={confirmUnlink}
      />
    </SettingsRow>
  )
}
