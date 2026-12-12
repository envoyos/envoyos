import { useAtomSet } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import { type Angle, draftOfAngle } from "@envoyos/tide-domain/ask/Angles"
import type { Subject } from "@envoyos/tide-domain/ask/Conversation"
import type { ConversationId } from "@envoyos/tide-domain/Ids"
import { openInX } from "@envoyos/tide-domain/notifications/Messages"
import { type Draft, textOf } from "@envoyos/tide-domain/suggestions/Draft"
import { effectiveDraft } from "@envoyos/tide-domain/suggestions/Lifecycle"
import type { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import { postLimit } from "@envoyos/tide-domain/text/PostLength"
import { useHaptics } from "@envoyos/tide-ui/haptics"
import { AngleCard as AngleCardView } from "@envoyos/tide-ui/tide/ask/angle-card"
import { SuggestionEditor } from "@envoyos/tide-ui/tide/suggestions/suggestion-editor"
import { toast } from "@envoyos/tide-ui/toast"
import { useNavigate } from "@tanstack/react-router"
import * as Cause from "effect/Cause"
import * as Exit from "effect/Exit"
import * as Option from "effect/Option"
import { useCallback, useState } from "react"
import { askSheetAtom } from "../../../atoms/askSheet.ts"
import { moveSuggestionAtom } from "../../../atoms/suggestions.ts"
import { useAccountRef } from "../../../hooks/useAccountRef.ts"
import { keepAngleAtom } from "../atoms/ask.ts"

const NOT_KEPT = "Keep needs the post captured: open it in X while the extension runs. Use copies the words."

/**
 * One angle Ask showed, with its moves: Use keeps it and opens X with it in a new tab, Keep keeps it for Home, and Edit
 * opens the editor, then keeps the owner's version.
 */
export function AngleCard({ angle, conversation, account, subject }: {
  readonly angle: Angle
  readonly conversation: ConversationId
  readonly account: Account
  /** What the conversation is about: an answer to pasted text or a screenshot can't be kept. */
  readonly subject: Subject | null
}) {
  // The server keeps a reply or a quote only to a post tide captured; pasted text and screenshots aren't one.
  const keepable = !((angle.kind === "reply" || angle.kind === "quote") &&
    (subject?._tag === "Text" || subject?._tag === "Screenshot"))
  const ref = useAccountRef(account)
  const keepAngle = useAtomSet(keepAngleAtom(angle.id), { mode: "promiseExit" })
  const move = useAtomSet(moveSuggestionAtom(account.id), { mode: "promiseExit" })
  const navigate = useNavigate()
  const setSheet = useAtomSet(askSheetAtom)
  const openSuggestions = useCallback(() => {
    setSheet(null)
    void navigate({ to: "/suggestions" })
  }, [navigate, setSheet])
  const haptic = useHaptics()
  const [kept, setKept] = useState<Suggestion | null>(null)
  const [edited, setEdited] = useState<Draft | null>(null)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)

  const keep = useCallback(async (open: boolean, own: Draft | null) => {
    // Opened before the request, or the browser blocks a tab opened after it.
    const tab = open ? window.open("about:blank", "_blank") : null
    setBusy(true)
    const exit = await keepAngle({
      conversation,
      angle: angle.id,
      open,
      account: account.id,
      ...(own === null ? {} : { edited: own })
    })
    setBusy(false)
    if (Exit.isSuccess(exit)) {
      haptic("success")
      setKept(exit.value.suggestion)
      if (own !== null) setEdited(own)
      if (tab !== null && exit.value.intentUrl !== null) {
        tab.opener = null
        tab.location.href = exit.value.intentUrl
      } else tab?.close()
      if (!open) {
        toast.success({
          title: "Kept",
          description: "Your reply is in Suggestions.",
          action: { label: "Open Suggestions", onAction: openSuggestions }
        })
      }
      return
    }
    tab?.close()
    haptic("error")
    const error = Cause.findErrorOption(exit.cause)
    const taken = Option.isSome(error) && error.value._tag === "Conflict" && error.value.reason === "openTarget"
    if (taken) {
      toast.error({
        title: "You already have a reply to this post",
        description: "It's waiting in Suggestions. Post or skip that one first.",
        action: { label: "Open Suggestions", onAction: openSuggestions }
      })
    } else toast.error({ title: "That angle wasn't kept", description: "Try again in a moment." })
  }, [account.id, angle.id, conversation, haptic, keepAngle, openSuggestions])

  // Not keepable: Use copies the words to paste under the post on X, and an edit stays here.
  const copy = useCallback(async () => {
    const text = textOf(edited ?? draftOfAngle(angle))
    try {
      await navigator.clipboard.writeText(text)
      toast.success({ title: "Copied", description: "Paste it under their post on X." })
    } catch {
      toast.error({ title: "Couldn't copy it", description: "Select the text and copy it yourself." })
    }
  }, [angle, edited])

  // Once kept, the suggestion is the record: Use opens it, and an edit changes it.
  const use = useCallback(() => {
    if (!keepable) return void copy()
    if (kept === null) return void keep(true, edited)
    const url = openInX({ kind: kept.kind, draft: effectiveDraft(kept), targetPostId: kept.targetPostId })
    if (url !== null) window.open(url, "_blank", "noopener,noreferrer")
  }, [copy, edited, keep, keepable, kept])
  const keepIt = useCallback(() => keep(false, null), [keep])
  const edit = useCallback(() => setEditing(true), [])
  const cancel = useCallback(() => setEditing(false), [])
  const save = useCallback(async (draft: Draft) => {
    setEditing(false)
    if (!keepable) return setEdited(draft)
    if (kept === null) return keep(false, draft)
    const exit = await move({ _tag: "Edit", id: kept.id, draft })
    if (Exit.isFailure(exit)) {
      toast.error({ title: "That edit wasn't saved", description: "Try again in a moment." })
      return
    }
    setEdited(draft)
    toast.success({ title: "Edit saved" })
  }, [keep, keepable, kept, move])

  return (
    <>
      <AngleCardView
        angle={angle}
        account={ref}
        onUse={use}
        {...(keepable ? { onKeep: keepIt } : { keepNote: NOT_KEPT })}
        onEdit={edit}
        kept={kept !== null}
        edited={edited}
        busy={busy}
      />
      {editing ?
        (
          <SuggestionEditor
            kind={(edited ?? draftOfAngle(angle)).kind}
            draft={edited ?? draftOfAngle(angle)}
            limit={postLimit(ref.verified ?? false)}
            onSave={save}
            onCancel={cancel}
            presentation="dialog"
          />
        ) :
        null}
    </>
  )
}
