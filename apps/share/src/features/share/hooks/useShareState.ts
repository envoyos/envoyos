/**
 * Derive the recipient's screen from the share atoms and keep the access rules of an open page: expiry, periodic
 * checks while the tab is visible, and clearing the preview when the page is left or hidden.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import { Exit, Option, Predicate } from "effect"
import { AsyncResult, Atom } from "effect/reactivity"
import { useEffect, useState } from "react"

import {
  checkAtom,
  commentAtom,
  currentFileAtom,
  downloadAtom,
  endedAtom,
  itemAtom,
  reviewedAtom,
  sendTextAtom,
  sessionEndsAtom
} from "../atoms/access.ts"
import { attemptsAtom, redeemAtom } from "../atoms/redeem.ts"
import { discardUploadAtom, sendFileAtom, uploadAtom } from "../atoms/upload.ts"
import { deriveShareState, type ShareState, Upload } from "../model/shareState.ts"

/**
 * What the recipient can do on the screen. `sendText` and `comment` resolve true once the server accepted the text,
 * so the composer can clear its draft.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ShareActions {
  readonly open: (passphrase: string) => void
  readonly retryPreview: () => void
  readonly verify: () => void
  readonly download: () => void
  readonly sendText: (content: string) => Promise<boolean>
  readonly comment: (content: string, revision: string | undefined) => Promise<boolean>
  readonly chooseFile: () => void
  readonly sendFile: (file: File) => void
  readonly pause: () => void
  readonly discard: () => void
}

/**
 * The screen state with the drop link's upload and the notice of the recipient's latest action. `busy` disables the controls while a request
 * runs. `concealed` hides the content while the tab is hidden or access has not been rechecked since.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ShareView {
  readonly state: ShareState
  readonly upload: Upload
  readonly notice?: string | undefined
  readonly busy: boolean
  readonly concealed: boolean
}

type Action = "download" | "text" | "comment" | "discard" | "empty" | "blank"

const notices = {
  download: ["Preparing download…", undefined, "Couldn’t download the text. Check your connection and try again."],
  text: [
    "Sending text…",
    "Text sent.",
    "Couldn’t confirm delivery. Check with the owner before sending the text again.",
    "This link takes no more text. Ask the owner for a new link."
  ],
  comment: [
    "Sending comment…",
    undefined,
    "Couldn’t send your comment. Check the document before trying again.",
    "This document takes no more comments. Ask the owner to update it."
  ],
  discard: ["Discarding upload…", undefined, "Check your connection and try again."]
} as const

const notice = (
  result: AsyncResult.AsyncResult<unknown, unknown>,
  [pending, sent, failed, full]: readonly [string, string | undefined, string, string?]
) => {
  if (result.waiting) return pending
  if (AsyncResult.isSuccess(result)) return sent
  if (!AsyncResult.isFailure(result)) return undefined

  const error = AsyncResult.error(result)
  const quota = Option.isSome(error) && Predicate.isTagged(error.value, "QuotaExceeded")

  return quota && full ? full : failed
}

const resolved = (exit: Exit.Exit<unknown, unknown>) => Exit.isSuccess(exit)

/**
 * Read the share atoms for the link `fragment`, or an empty string when the page opened without one.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useShareState(fragment: string): ShareView & { readonly actions: ShareActions } {
  const redeem = useAtomValue(redeemAtom)
  const attempts = useAtomValue(attemptsAtom)
  const ended = useAtomValue(endedAtom)
  const sessionEnds = useAtomValue(sessionEndsAtom)
  const item = useAtomValue(itemAtom)
  const file = useAtomValue(currentFileAtom)
  const reviewed = useAtomValue(reviewedAtom)
  const check = useAtomValue(checkAtom)
  const upload = useAtomValue(uploadAtom)
  const download = useAtomValue(downloadAtom)
  const text = useAtomValue(sendTextAtom)
  const comment = useAtomValue(commentAtom)
  const discard = useAtomValue(discardUploadAtom)

  const setRedeem = useAtomSet(redeemAtom)
  const setEnded = useAtomSet(endedAtom)
  const runCheck = useAtomSet(checkAtom)
  const runDownload = useAtomSet(downloadAtom)
  const runText = useAtomSet(sendTextAtom, { mode: "promiseExit" })
  const runComment = useAtomSet(commentAtom, { mode: "promiseExit" })
  const runSendFile = useAtomSet(sendFileAtom)
  const setUpload = useAtomSet(uploadAtom)
  const runDiscard = useAtomSet(discardUploadAtom)
  const refreshItem = useAtomRefresh(itemAtom)

  const [action, setAction] = useState<Action>()
  const [concealed, setConcealed] = useState(false)

  const grant = AsyncResult.isSuccess(redeem) ? redeem.value : undefined
  const open = !!grant && !ended

  const endsAt = sessionEnds ?? grant?.expiresAt

  useEffect(() => {
    if (!endsAt || ended) return

    const timer = window.setTimeout(() => setEnded("session"), endsAt - Date.now())

    return () => window.clearTimeout(timer)
  }, [ended, endsAt, setEnded])

  useEffect(() => {
    if (!fragment) return

    // A history restoration must never repaint a private preview.
    const leave = () => setEnded((current) => current ?? "left")

    window.addEventListener("pagehide", leave)
    return () => window.removeEventListener("pagehide", leave)
  }, [fragment, setEnded])

  useEffect(() => {
    if (!open) return

    const recheck = () => {
      if (!document.hidden) runCheck()
    }
    const visibility = () => {
      if (document.hidden) setConcealed(true)
      else runCheck()
    }
    const timer = window.setInterval(recheck, 30_000)

    window.addEventListener("focus", recheck)
    document.addEventListener("visibilitychange", visibility)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener("focus", recheck)
      document.removeEventListener("visibilitychange", visibility)
    }
  }, [open, runCheck])

  useEffect(() => {
    if (AsyncResult.isSuccess(check) && !check.waiting && !document.hidden) setConcealed(false)
  }, [check])

  const state = deriveShareState({
    fragment: !!fragment,
    ended,
    attempts,
    redeem,
    item,
    file,
    reviewed,
    comment: action === "comment" ? comment : undefined,
    verified: !AsyncResult.isFailure(check),
    upload
  })

  const latest = action === "empty"
    ? "Write a comment before sending."
    : action === "blank"
    ? "Write a message before sending."
    : action === "download"
    ? notice(download, notices.download)
    : action === "text"
    ? notice(text, notices.text)
    : action === "comment"
    ? notice(comment, notices.comment)
    : action === "discard" && !AsyncResult.isSuccess(discard)
    ? notice(discard, notices.discard)
    : undefined

  const actions: ShareActions = {
    open: (passphrase) => setRedeem({ fragment, ...(passphrase ? { passphrase } : {}) }),
    retryPreview: refreshItem,
    verify: () => runCheck(),
    download: () => {
      setAction("download")
      runDownload()
    },
    sendText: (content) => {
      if (!content.trim()) {
        setAction("blank")
        return Promise.resolve(false)
      }

      setAction("text")
      return runText(content).then(resolved)
    },
    comment: (content, revision) => {
      if (!content.trim()) {
        setAction("empty")
        return Promise.resolve(false)
      }

      setAction("comment")
      return runComment({ content, revision }).then(resolved)
    },
    chooseFile: () =>
      setUpload((current) =>
        Upload.Idle({
          discard: current._tag === "Idle" ? current.discard : current._tag === "Paused",
          resume: false,
          cleared: false
        })
      ),
    sendFile: (selected) => {
      setAction(undefined)
      runSendFile(selected)
    },
    pause: () => {
      // Interrupting the write disposes its context, so its own interrupt handler cannot record the pause.
      if (upload._tag === "Running") setUpload(Upload.Paused({ progress: upload.progress }))
      runSendFile(Atom.Interrupt)
    },
    discard: () => {
      setAction("discard")
      runDiscard()
    }
  }

  return {
    state,
    upload,
    notice: latest ?? (upload._tag === "Idle" ? upload.notice : undefined),
    busy: redeem.waiting || download.waiting || text.waiting || comment.waiting || discard.waiting ||
      upload._tag === "Running",
    concealed,
    actions
  }
}
