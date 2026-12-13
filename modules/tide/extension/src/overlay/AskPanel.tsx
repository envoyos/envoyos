import type { Angle } from "@envoyos/tide-domain/ask/Angles"
import type { ConversationId, XPostId } from "@envoyos/tide-domain/Ids"
import type { OverlayAccount } from "@envoyos/tide-domain/overlay/Overlay"
import { Button } from "@envoyos/tide-ui/button"
import { AngleCard } from "@envoyos/tide-ui/tide/ask/angle-card"
import { DropMark } from "@envoyos/tide-ui/tide/logo"
import { isPrivatePage } from "@envoyos/tide-x/Pages"
import { ArrowUpIcon, CheckIcon, ChevronDownIcon, XIcon } from "lucide-react"
import { type ChangeEvent, type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ask } from "../shared/Messages.ts"
import type { Exchange, Reply, Turn, View } from "../shared/Overlay.ts"
import { fill } from "./Composer.ts"

interface PanelProps {
  readonly postId: XPostId
  readonly view: View
  readonly close: () => void
  readonly signal: AbortSignal
}

export function AskPanel({ postId, view, close, signal }: PanelProps) {
  const [id, setId] = useState(view.viewer ?? view.accounts[0]?.id)
  const account = view.accounts.find((a) => a.id === id)
  const [choosing, setChoosing] = useState(false)
  const panel = useRef<HTMLElement>(null)
  const picker = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && panel.current?.getClientRects().length) {
        event.stopPropagation()
        if (choosing) {
          setChoosing(false)
          picker.current?.focus()
        } else close()
      }
    }
    window.addEventListener("keydown", escape, true)
    return () => window.removeEventListener("keydown", escape, true)
  }, [close, choosing])
  return (
    <aside
      ref={panel}
      aria-label="Ask tide"
      className="flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-bg text-fg shadow-2xl"
    >
      <header className="flex shrink-0 items-center gap-2 border-b border-border p-3">
        <DropMark size={20} />
        <h2 className="grow text-base font-semibold">Ask tide</h2>
        {account && (
          <div
            className="relative max-w-[56%]"
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setChoosing(false)
            }}
          >
            <button
              type="button"
              ref={picker}
              aria-label={`Ask as @${account.handle}`}
              aria-expanded={choosing}
              className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-field py-1 pr-2 pl-1 text-sm font-medium hover:bg-hover focus-ring"
              onClick={() => setChoosing(!choosing)}
            >
              <AccountIcon account={account} />
              <span className="truncate">@{account.handle}</span>
              <ChevronDownIcon size={14} className="shrink-0 text-fg-muted" />
            </button>
            {choosing && (
              <div
                role="group"
                aria-label="Choose account"
                className="absolute top-full right-0 z-10 mt-2 max-h-56 w-52 overflow-auto rounded-xl border border-border bg-bg p-1 shadow-menu"
              >
                <p className="px-2 py-1.5 text-xs text-fg-muted">Ask as</p>
                {view.accounts.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={option.id === id}
                    className="flex w-full items-center gap-2 rounded-lg p-2 text-sm hover:bg-hover focus-ring"
                    onClick={() => {
                      setId(option.id)
                      setChoosing(false)
                      picker.current?.focus()
                    }}
                  >
                    <AccountIcon account={option} />
                    <span className="truncate">@{option.handle}</span>
                    {option.id === id && <CheckIcon className="ml-auto" size={15} />}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <Button variant="ghost" size="icon-sm" onClick={close} aria-label="Close">
          <XIcon />
        </Button>
      </header>
      {account
        ? <Conversation key={account.id} postId={postId} account={account} signal={signal} />
        : <p className="p-4">Add an account in tide first.</p>}
    </aside>
  )
}

function AccountIcon({ account }: { readonly account: OverlayAccount }) {
  const [failed, setFailed] = useState<string>()
  const src = account.avatarUrl
  if (src && src !== failed && src.startsWith("https://pbs.twimg.com/profile_images/")) {
    return <img alt="" className="size-6 shrink-0 rounded-full" src={src} onError={() => setFailed(src)} />
  }

  return (
    <span
      aria-hidden="true"
      className="grid size-6 shrink-0 place-items-center rounded-full bg-bg-3 text-xs font-semibold border-2"
      style={{ borderColor: account.colour }}
    >
      {account.handle.slice(0, 1).toUpperCase()}
    </span>
  )
}

function Conversation(
  { postId, account, signal }: {
    readonly postId: XPostId
    readonly account: OverlayAccount
    readonly signal: AbortSignal
  }
) {
  const [loading, setLoading] = useState(true)
  const [retry, setRetry] = useState(0)
  const [historyError, setHistoryError] = useState("")
  const [post, setPost] = useState<{ readonly handle: string | null; readonly text: string } | null>(null)
  useEffect(() => {
    let active = true
    setLoading(true)
    setHistoryError("")
    void ask({ type: "askHistory", account: account.id, postId }).then((answer) => {
      if (!active || signal.aborted) return
      setLoading(false)
      if ("problem" in answer) return setHistoryError(answer.problem)
      setPost(answer.post)
      setConversationId(answer.conversationId)
      setTurns(answer.turns)
    }).catch(() => {
      if (active && !signal.aborted) {
        setHistoryError("Couldn't load this conversation.")
        setLoading(false)
      }
    })
    return () => {
      active = false
    }
  }, [postId, account.id, signal, retry])
  const [turns, setTurns] = useState<ReadonlyArray<Exchange>>([])
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState("")
  const [conversationId, setConversationId] = useState<ConversationId | null>(null)
  const port = useRef<chrome.runtime.Port | null>(null)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => () => port.current?.disconnect(), [])
  useEffect(() => {
    if ((turns.length || problem) && list.current) list.current.scrollTop = list.current.scrollHeight
  }, [turns, problem])

  const send = useCallback((question: string) => {
    if (!question.trim() || port.current || signal.aborted || isPrivatePage(location.pathname)) return
    const channel = chrome.runtime.connect({ name: "ask" })
    port.current = channel
    const finish = () => {
      if (port.current !== channel) return
      port.current = null
      channel.disconnect()
      setBusy(false)
    }
    channel.onDisconnect.addListener(() => {
      if (port.current === channel) {
        setProblem("Lost the connection to tide.")
        finish()
      }
    })
    setBusy(true)
    setProblem("")
    setMessage("")
    const id = crypto.randomUUID()
    setTurns((all) => [...all, { question, text: "", angles: [], id }])
    channel.onMessage.addListener((reply: Reply) => {
      if (signal.aborted || isPrivatePage(location.pathname)) return finish()
      switch (reply.type) {
        case "started":
          return setConversationId(reply.id)
        case "problem":
          setProblem(reply.problem)
          return finish()
        case "done":
          return finish()
        case "angles":
        case "text":
          setTurns((all) =>
            all.map((turn) =>
              turn.id !== id
                ? turn
                : reply.type === "text"
                ? { ...turn, text: turn.text + reply.delta }
                : { ...turn, angles: [...turn.angles, ...reply.angles] }
            )
          )
      }
    })
    channel.postMessage({ conversationId, postId, account: account.id, message: question.trim() } satisfies Turn)
  }, [account.id, conversationId, postId, signal])
  const submit = useCallback((event: FormEvent) => {
    event.preventDefault()
    send(message)
  }, [message, send])
  const change = useCallback((event: ChangeEvent<HTMLInputElement>) => setMessage(event.target.value), [])
  const suggest = useCallback(() => send("Suggest two ways to answer this post."), [send])
  const shorter = useCallback(() => send("Shorter"), [send])
  const spicier = useCallback(() => send("Spicier"), [send])
  if (loading) return <p role="status" className="p-4 text-sm text-fg-muted">Loading conversation…</p>
  if (historyError) {
    return (
      <div role="alert" className="grid justify-items-start gap-3 p-4">
        <p>{historyError}</p>
        <Button size="sm" onClick={() => setRetry((n) => n + 1)}>Retry</Button>
        <Button size="sm" variant="ghost" onClick={() => setHistoryError("")}>Start a new chat</Button>
      </div>
    )
  }
  return (
    <>
      <div className="flex shrink-0 items-center gap-2 border-b border-border px-4 py-3 text-sm">
        <div className="min-w-0 grow border-l-2 border-border pl-3">
          {post?.handle && <p className="font-medium">@{post.handle}</p>}
          <p className="line-clamp-2 text-fg-muted [overflow-wrap:anywhere]">
            {post ? post.text || "Media post" : "This post isn't in tide yet."}
          </p>
        </div>
        {turns.length > 0 && (
          <Button
            size="xs"
            variant="ghost"
            disabled={busy}
            onClick={() => {
              setTurns([])
              setConversationId(null)
              setProblem("")
              setMessage("")
            }}
          >
            New chat
          </Button>
        )}
      </div>
      <div ref={list} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-3">
        {!turns.length && (
          <div className="my-auto flex flex-col items-center gap-3 text-center">
            <p className="font-medium">What would you like to say?</p>
            <Button size="sm" variant="outline" onClick={suggest}>Suggest two replies</Button>
          </div>
        )}
        {turns.map((turn) => (
          <div key={turn.id} className="flex shrink-0 flex-col gap-3 [overflow-wrap:anywhere]">
            <p className="ml-8 self-end rounded-2xl bg-bg-3 px-3 py-2">{turn.question}</p>
            <p className="whitespace-pre-wrap">{turn.text}</p>
            {conversationId &&
              turn.angles.map((angle) => (
                <Card
                  key={angle.id}
                  angle={angle}
                  postId={postId}
                  account={account}
                  conversationId={conversationId}
                  signal={signal}
                />
              ))}
          </div>
        ))}
        {busy && <output className="text-fg-muted">Answering…</output>}
        {problem && (
          <div role="alert" className="rounded-xl border border-border bg-field p-3">
            <p className="text-danger-fg">{problem}</p>
            <button
              type="button"
              className="mt-2 font-medium hover:underline focus-ring"
              onClick={() => {
                setMessage(turns.at(-1)?.question ?? "")
                setProblem("")
              }}
            >
              Edit question
            </button>
          </div>
        )}
      </div>
      <form className="flex shrink-0 flex-col gap-2 border-t border-border p-3" onSubmit={submit}>
        {!problem && !busy && turns.some((turn) => turn.text || turn.angles.length) && (
          <div className="flex gap-2">
            <Button type="button" size="xs" variant="secondary" onClick={shorter} disabled={busy}>Shorter</Button>
            <Button type="button" size="xs" variant="secondary" onClick={spicier} disabled={busy}>Spicier</Button>
          </div>
        )}
        <div className="flex gap-2">
          <input
            className="min-w-0 grow rounded-xl bg-field px-3 text-base"
            aria-label="Ask about this post"
            placeholder="Ask about this post"
            value={message}
            maxLength={4000}
            onChange={change}
          />
          <Button type="submit" size="icon-sm" disabled={busy || !message.trim()} aria-label="Send">
            <ArrowUpIcon />
          </Button>
        </div>
      </form>
    </>
  )
}

function Card(
  { angle, account, postId, conversationId, signal }: {
    readonly angle: Angle
    readonly account: OverlayAccount
    readonly postId: XPostId
    readonly conversationId: ConversationId
    readonly signal: AbortSignal
  }
) {
  const [edited, setEdited] = useState<Angle | null>(null)
  const [editing, setEditing] = useState(false)
  const [kept, setKept] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState("")
  const ref = useMemo(() => ({ ...account, avatarUrl: account.avatarUrl ?? null }), [account])
  const shown = edited ?? angle
  const edit = useCallback(() => setEditing(true), [])
  const save = useCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const parts = new FormData(event.currentTarget).getAll("text").map((value) => String(value).trim())
    if (!parts[0] || parts.includes("")) return
    setEdited({ ...angle, text: parts[0], ...(angle.parts ? { parts } : {}) })
    setEditing(false)
  }, [angle])
  const act = useCallback(async (use: boolean) => {
    if (isPrivatePage(location.pathname) || signal.aborted || busy) return
    setBusy(true)
    try {
      const notice = use ? await fill(postId, shown, signal) : ""
      if (notice === null || signal.aborted || isPrivatePage(location.pathname)) return
      setStatus(notice)
      if (kept) return
      const answer = await ask({ type: "keepAngle", conversationId, angleId: angle.id, account: account.id, edited })
      if (answer && "kept" in answer) setKept(true)
      else setStatus([notice, answer?.problem ?? "Couldn't keep this angle."].join(" "))
    } catch {
      setStatus("Couldn't finish. Check the draft and your connection.")
    } finally {
      setBusy(false)
    }
  }, [angle.id, account.id, busy, conversationId, edited, kept, postId, shown, signal])
  const useAngle = useCallback(() => void act(true), [act])
  const keep = useCallback(() => void act(false), [act])
  if (editing) {
    return (
      <form className="grid gap-2" onSubmit={save}>
        {(shown.parts ?? [shown.text]).map((text, i) => (
          <textarea
            // The fixed slots are edited in place and never reordered.
            // oxlint-disable-next-line react/no-array-index-key
            key={`${shown.id}:${i}`}
            required
            className="min-h-24 rounded-xl bg-field p-3"
            name="text"
            defaultValue={text}
            maxLength={4000}
            aria-label={`Edit part ${i + 1}`}
          />
        ))}
        <Button size="sm" type="submit">Done</Button>
      </form>
    )
  }
  return (
    <div>
      <AngleCard
        size="compact"
        angle={shown}
        account={ref}
        kept={kept}
        busy={busy}
        onUse={useAngle}
        onKeep={keep}
        {...(kept ? {} : { onEdit: edit })}
      />
      {status && <output className="mt-2 text-sm text-fg-muted">{status}</output>}
    </div>
  )
}
