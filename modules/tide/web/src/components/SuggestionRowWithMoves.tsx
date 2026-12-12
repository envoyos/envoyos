import { useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import { RegistryContext } from "@effect/atom-react/RegistryContext"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import { type Draft, mediaOf } from "@envoyos/tide-domain/suggestions/Draft"
import { isOriginal } from "@envoyos/tide-domain/suggestions/Kinds"
import { effectiveDraft } from "@envoyos/tide-domain/suggestions/Lifecycle"
import type { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import { postLimit } from "@envoyos/tide-domain/text/PostLength"
import type { EditorImages } from "@envoyos/tide-ui/tide/suggestions/editor-images"
import { NoteDialog } from "@envoyos/tide-ui/tide/suggestions/note-dialog"
import type { RowActionHandlers } from "@envoyos/tide-ui/tide/suggestions/row-actions"
import { ScheduleDialog } from "@envoyos/tide-ui/tide/suggestions/schedule-dialog"
import { SkipDialog, type SkipFeedback } from "@envoyos/tide-ui/tide/suggestions/skip-dialog"
import { editsInline, SuggestionEditor } from "@envoyos/tide-ui/tide/suggestions/suggestion-editor"
import type { DraftImage } from "@envoyos/tide-ui/tide/suggestions/suggestion-images"
import { type RowOutcome, SuggestionRow } from "@envoyos/tide-ui/tide/suggestions/suggestion-row"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import { type ReactNode, use, useCallback, useMemo, useState } from "react"
import { flushSync } from "react-dom"
import { askSheetAtom } from "../atoms/askSheet.ts"
import { draftImagesAtom, removeImageAtom, uploadImageAtom } from "../atoms/draftImages.ts"
import { targetOfAtom } from "../atoms/posts.ts"
import { useAccountRef } from "../hooks/useAccountRef.ts"
import { useScheduleSlots } from "../hooks/useScheduleSlots.ts"
import { useSuggestionMoves } from "../hooks/useSuggestionMoves.ts"

const NO_IMAGES = Atom.make(AsyncResult.success<Array<DraftImage>>([]))

/** The kinds whose drafts hold images. */
const WITH_IMAGES = new Set(["post", "quote", "thread", "visual"])

type Open = "schedule" | "skip" | "note" | "edit" | null

/**
 * A suggestion with every move it allows, wherever it shows (Home, the Calendar's sheet): the row, its moves through
 * `useSuggestionMoves`, and the dialogs its menu opens (schedule, skip, note, and the editor, in place for short kinds
 * and in a dialog for long ones). A move that takes it out of a list sets which way it leaves first.
 */
export function SuggestionRowWithMoves(
  { suggestion, account, timeZone, shortcuts = false, density = "full", timer }: {
    readonly suggestion: Suggestion
    readonly account: Account
    readonly timeZone: string
    /** Shows the single keys in its menu, for a list that binds them. */
    readonly shortcuts?: boolean
    readonly density?: "full" | "compact"
    /** Counts down in place of the expiry: a reply window's countdown. */
    readonly timer?: ReactNode
  }
) {
  const ref = useAccountRef(account)
  const target = useAtomValue(targetOfAtom(suggestion))
  const moves = useSuggestionMoves(suggestion, account, timeZone)
  const { slots, shading } = useScheduleSlots(account.id)
  const [open, setOpen] = useState<Open>(null)
  const [leaving, setLeaving] = useState<RowOutcome>(null)

  // While the links load, each image keeps its tile, so the row doesn't grow when they arrive.
  const media = useMemo(() => mediaOf(effectiveDraft(suggestion)), [suggestion])
  const ids = media.join(",")
  const stored = useAtomValue(ids === "" ? NO_IMAGES : draftImagesAtom(ids))
  const waiting = useMemo(() => media.map((id) => ({ id, url: "" })), [media])
  const images = AsyncResult.isSuccess(stored) ? stored.value : waiting

  const registry = use(RegistryContext)
  const removeImage = useAtomSet(removeImageAtom)
  const { id } = suggestion
  const editorImages = useMemo((): EditorImages | undefined =>
    !WITH_IMAGES.has(suggestion.kind) ? undefined : {
      known: images,
      upload: (part) => (file, onProgress) => {
        const atom = uploadImageAtom(crypto.randomUUID())
        const release = registry.mount(atom)
        registry.set(atom, { id, part, file, onProgress })
        return Effect.runPromise(AtomRegistry.getResult(registry, atom, { suspendOnWaiting: true })).finally(release)
      },
      remove: (mediaId) => removeImage({ id, mediaId })
    }, [id, images, registry, removeImage, suggestion.kind])

  // The way out is set before the move, so the row's last render already knows which way it leaves.
  const away = useCallback((outcome: RowOutcome) => flushSync(() => setLeaving(outcome)), [])
  const close = useCallback(() => setOpen(null), [])
  const show = useCallback((next: Exclude<Open, null>) => () => setOpen(next), [])
  const { keep, posted, unschedule, schedule, skip, edit, note } = moves
  const openAsk = useAtomSet(askSheetAtom)
  const { targetPostId } = suggestion

  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const actions = useMemo((): RowActionHandlers => ({
    menuRef: setAnchor,
    onKeep: () => {
      // A kept reply stays on Home; a kept original goes to the Calendar's tray.
      if (isOriginal(suggestion.kind)) away("done")
      return keep()
    },
    onSchedule: show("schedule"),
    onUnschedule: unschedule,
    onPosted: () => {
      away("done")
      return posted()
    },
    onEdit: show("edit"),
    onNote: show("note"),
    onSkip: show("skip"),
    onAsk: targetPostId === null ?
      undefined :
      () => openAsk({ _tag: "New", subject: { _tag: "Post", postId: targetPostId }, account: account.id })
  }), [account.id, away, keep, openAsk, posted, show, suggestion.kind, targetPostId, unschedule])

  const scheduleAt = useCallback((at: Date) => {
    away("done")
    return schedule(at)
  }, [away, schedule])
  const skipWith = useCallback((feedback: SkipFeedback) => {
    away("skipped")
    return skip(feedback)
  }, [away, skip])
  const save = useCallback((draft: Draft) => {
    setOpen(null)
    return edit(draft)
  }, [edit])
  const toggle = useCallback((next: boolean) => setOpen((current) => next ? current : null), [])

  const editing = open === "edit"
  const inline = editsInline(suggestion.kind)
  const editor = (
    <SuggestionEditor
      kind={suggestion.kind}
      draft={effectiveDraft(suggestion)}
      limit={postLimit(ref.verified ?? false)}
      onSave={save}
      onCancel={close}
      presentation={inline ? "inline" : "dialog"}
      images={editorImages}
    />
  )
  const until = useMemo(() => DateTime.toDate(suggestion.expiresAt), [suggestion.expiresAt])
  const scheduledAt = useMemo(
    () => suggestion.scheduledAt === null ? null : DateTime.toDate(suggestion.scheduledAt),
    [suggestion.scheduledAt]
  )

  return (
    <>
      <SuggestionRow
        suggestion={suggestion}
        account={ref}
        target={AsyncResult.isSuccess(target) ? target.value : null}
        images={images}
        timeZone={timeZone}
        actions={actions}
        shortcuts={shortcuts}
        density={density}
        leaving={leaving}
        {...(timer === undefined ? {} : { timer })}
        {...(editing && inline ? { editor } : {})}
      />
      {editing && !inline ? editor : null}
      <ScheduleDialog
        open={open === "schedule"}
        onOpenChange={toggle}
        slots={slots}
        {...(shading === undefined ? {} : { shading })}
        until={until}
        scheduledAt={scheduledAt}
        onSchedule={scheduleAt}
        timeZone={timeZone}
        title={isOriginal(suggestion.kind) ? "Schedule it" : "Schedule a reminder"}
      />
      <SkipDialog anchor={anchor} open={open === "skip"} onOpenChange={toggle} onSkip={skipWith} />
      <NoteDialog
        anchor={anchor}
        open={open === "note"}
        onOpenChange={toggle}
        previous={suggestion.lastNote}
        onSave={note}
      />
    </>
  )
}
