import { useAtomSet } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import type { Angle } from "@envoyos/tide-domain/ask/Angles"
import { postIdOfLink } from "@envoyos/tide-domain/ask/Subjects"
import type { AccountId } from "@envoyos/tide-domain/Ids"
import type { MemoryEntry } from "@envoyos/tide-domain/memory/Memory"
import { Spinner } from "@envoyos/tide-ui/spinner"
import { AskComposer } from "@envoyos/tide-ui/tide/ask/ask-composer"
import { AskThread, type AskTurnView } from "@envoyos/tide-ui/tide/ask/ask-thread"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import { toast } from "@envoyos/tide-ui/toast"
import { Link } from "@tanstack/react-router"
import * as Exit from "effect/Exit"
import * as Option from "effect/Option"
import { ArrowLeftIcon, ArrowUpRightIcon } from "lucide-react"
import { type ClipboardEvent, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react"
import type { AskOpening } from "../../../atoms/askSheet.ts"
import { AccountPicker } from "../../../components/AccountPicker.tsx"
import { appName } from "../../../lib/identity.ts"
import { uploadScreenshotAtom } from "../atoms/ask.ts"
import { useAsk } from "../hooks/useAsk.ts"
import { toolWords, type Turn } from "../model/thread.ts"
import { AngleCard } from "./AngleCard.tsx"
import { SaveThis } from "./SaveThis.tsx"
import { SubjectCard } from "./SubjectCard.tsx"

const SCREENSHOT_TYPES = new Set(["image/png", "image/jpeg", "image/webp"])

/** The quick follow-ups after an answer, and what each sends. */
const FOLLOW_UPS: Readonly<Record<string, string>> = {
  Shorter: "Make it shorter.",
  Spicier: "Make it spicier.",
  "As a thread": "Turn it into a thread.",
  "From another account": "Which of my other accounts should say this, and how?"
}
const FOLLOW_UP_LABELS = Object.keys(FOLLOW_UPS)

/** What to start with when there is a subject and nothing said yet. */
const STARTERS: Readonly<Record<string, string>> = {
  "Suggest a reply": "Give me two or three angles to answer this.",
  "Is it worth replying?": "What's this post really saying, and is it worth answering?",
  "Draft a quote post": "How would I quote this?"
}
const STARTER_LABELS = Object.keys(STARTERS)
const NO_CHIPS: ReadonlyArray<string> = []

// The reader follows the answer as it streams, unless they scrolled up to read.
const FOLLOW_WITHIN = 80

/**
 * One conversation with Ask tide: what it's about and which account it's for (both changeable until the
 * first message), the thread streaming in, and the composer. Pasting an X link or a screenshot into the empty
 * composer of a new conversation makes it the subject.
 */
export function AskConversation({ opening, accounts, defaultAccount, page = false }: {
  readonly page?: boolean
  readonly opening: AskOpening
  readonly accounts: ReadonlyArray<Account>
  readonly defaultAccount: AccountId | null
}) {
  const { state, running, send: sendText, stop, retry, reload, chooseAccount, chooseSubject } = useAsk(
    opening,
    defaultAccount
  )
  const upload = useAtomSet(uploadScreenshotAtom, { mode: "promiseExit" })
  const [uploading, setUploading] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const following = useRef(true)

  const account = accounts.find((each) => each.id === state.account) ?? accounts[0]
  const handles = useMemo(() => new Map(accounts.map((each) => [each.id as string, `@${each.handle}`])), [accounts])
  const handleOf = useCallback(
    (ref: string) => handles.get(ref) ?? (ref.startsWith("account_") ? "your account" : `@${ref.replace(/^@/, "")}`),
    [handles]
  )
  const turns = useMemo(() => state.turns.map((turn) => viewOf(turn, handleOf)), [handleOf, state.turns])
  const started = state.conversationId !== null

  const onScroll = useCallback(() => {
    const element = scroller.current
    if (element !== null) {
      following.current = element.scrollHeight - element.scrollTop - element.clientHeight < FOLLOW_WITHIN
    }
  }, [])
  // Each change to the thread (a word streamed in, a card) keeps a following reader at the bottom.
  useLayoutEffect(() => {
    const element = scroller.current
    if (element === null || !following.current || turns.length === 0) return
    element.scrollTop = element.scrollHeight
  }, [turns])

  const paste = useCallback((event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (started || event.currentTarget.value !== "") return
    const file = [...event.clipboardData.files].find((each) => SCREENSHOT_TYPES.has(each.type))
    if (file !== undefined) {
      event.preventDefault()
      setUploading(true)
      void upload(file).then((exit) => {
        setUploading(false)
        if (Exit.isSuccess(exit)) return chooseSubject({ _tag: "Screenshot", mediaId: exit.value })
        toast.error({ title: "That screenshot didn't upload", description: "Try pasting it again." })
      })
      return
    }
    const text = event.clipboardData.getData("text").trim()
    if (Option.isSome(postIdOfLink(text))) {
      event.preventDefault()
      chooseSubject({ _tag: "Link", url: text })
    }
  }, [chooseSubject, started, upload])
  const clearSubject = useCallback(() => chooseSubject(null), [chooseSubject])
  // A new message always brings the reader to the bottom.
  const send = useCallback((text: string) => {
    following.current = true
    void sendText(text)
  }, [sendText])
  const followUp = useCallback((label: string) => send(FOLLOW_UPS[label] ?? label), [send])
  const starters = opening._tag === "New" && opening.starters !== undefined ? opening.starters : STARTERS
  const starter = useCallback((label: string) => send(starters[label] ?? label), [send, starters])

  const renderAngle = useCallback(
    (angle: Angle) =>
      state.conversationId === null || account === undefined ?
        null :
        <AngleCard angle={angle} conversation={state.conversationId} account={account} subject={state.subject} />,
    [account, state.conversationId, state.subject]
  )
  const renderProposal = useCallback((entry: MemoryEntry) => <SaveThis entry={entry} />, [])

  const answered = turns.some((turn) => turn._tag === "Tide" && turn.status === "done")
  const starterLabels = useMemo(() => starters === STARTERS ? STARTER_LABELS : Object.keys(starters), [starters])
  const canChoose = !started && turns.length === 0 && state.load !== "loading"
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {page && (
        <header className="flex h-16 shrink-0 items-center gap-3 border-b border-divider px-3 sm:px-4">
          <Link
            to="/asks"
            aria-label={`Back to Ask ${appName}`}
            className="grid size-9 shrink-0 place-items-center rounded-full outline-none focus-ring hover:bg-hover"
          >
            <ArrowLeftIcon className="size-5" />
          </Link>
          <h1 className="truncate text-[17px] font-semibold" title={state.title}>{state.title || `Ask ${appName}`}</h1>
          {account && account.id === state.account && (
            <span className="ms-auto max-w-[35%] shrink-0 truncate text-sm text-fg-muted">@{account.handle}</span>
          )}
        </header>
      )}
      <div
        ref={scroller}
        onScroll={onScroll}
        className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-1 data-page:pt-5 sm:px-5"
        data-page={page || undefined}
      >
        <SubjectCard subject={state.subject} uploading={uploading} onClear={canChoose ? clearSubject : undefined} />
        {state.load === "loading" ?
          <Spinner label="Loading the conversation" className="mx-auto my-8" /> :
          state.load === "failed" ?
          <LoadProblem onRetry={reload} className="my-4">Couldn't load this conversation.</LoadProblem> :
          turns.length === 0 ?
          state.subject !== null ?
            (
              <div className="mt-3 flex flex-col gap-1">
                {starterLabels.map((label) => <Starter key={label} label={label} onPick={starter} />)}
              </div>
            ) :
            uploading ?
            null :
            (
              <p className="mx-auto max-w-64 pt-16 text-center text-[15px] leading-6 text-fg-muted text-pretty">
                Paste an X post or screenshot, or ask about your account.
              </p>
            ) :
          (
            <AskThread
              turns={turns}
              renderAngle={renderAngle}
              renderProposal={renderProposal}
              onRetry={retry}
              className="py-5"
            />
          )}
      </div>
      {canChoose && account && (
        <AccountPicker
          accounts={accounts}
          picked={account.id}
          onPick={chooseAccount}
          className="max-h-24 shrink-0 overflow-y-auto px-4 pt-2 sm:px-5"
        />
      )}
      {state.load === "ready" && (
        <AskComposer
          running={running}
          onSend={send}
          onStop={stop}
          placeholder={turns.length > 0 ? "Ask a follow-up…" : state.subject ? "Ask about this…" : "Ask anything…"}
          followUps={answered && !running ? FOLLOW_UP_LABELS : NO_CHIPS}
          onFollowUp={followUp}
          onPaste={paste}
          className="shrink-0 px-4 pt-3 pb-4 sm:px-5 sm:pb-5"
        />
      )}
    </div>
  )
}

function Starter({ label, onPick }: { readonly label: string; readonly onPick: (label: string) => void }) {
  const pick = useCallback(() => onPick(label), [label, onPick])
  return (
    <button
      type="button"
      onClick={pick}
      className="group flex min-h-11 items-center justify-between gap-3 rounded-xl px-3 py-2 text-start text-[15px] font-medium outline-none focus-ring hover:bg-hover"
    >
      {label}
      <ArrowUpRightIcon aria-hidden="true" className="size-4 shrink-0 text-fg-muted group-hover:text-accent" />
    </button>
  )
}

const viewOf = (turn: Turn, handleOf: (account: string) => string): AskTurnView =>
  turn._tag === "You" ? turn : {
    ...turn,
    blocks: turn.blocks.map((block) =>
      block._tag === "Tools" ?
        {
          ...block,
          rows: block.rows.map((row) => ({ id: row.id, state: row.state, words: toolWords(row, handleOf) }))
        } :
        block
    )
  }
