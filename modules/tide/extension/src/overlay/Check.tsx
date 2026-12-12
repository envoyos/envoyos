import type { DraftNote } from "@envoyos/tide-domain/api/AskApi"
import { Button } from "@envoyos/tide-ui/button"
import { CheckNotes } from "@envoyos/tide-ui/tide/overlay/check-notes"
import { useCallback, useState } from "react"
import { ask } from "../shared/Messages.ts"
import { allowed, editorFor } from "./Selectors.ts"

export function Check({ button }: { readonly button: Element }) {
  const [notes, setNotes] = useState<ReadonlyArray<DraftNote>>([])
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState("")
  const dismiss = useCallback((index: number) => setNotes((all) => all.filter((_, i) => i !== index)), [])
  const clear = useCallback(() => setStatus(""), [])
  const check = useCallback(async () => {
    if (!allowed(button)) return
    const editor = editorFor(button)
    if (!editor) return
    const text = editor.innerText.trim()
    setNotes([])
    if (!text) return setStatus("Write something first.")
    if (text.length > 25000) return setStatus("Check up to 25,000 characters at a time.")
    setBusy(true)
    setStatus("")
    try {
      const view = await ask({ type: "overlayRead", postIds: [], handles: [] })
      if (!allowed(button) || !allowed(editor)) return
      const account = view?.viewer ?? (view?.accounts.length === 1 ? view.accounts[0]?.id : null)
      if (!account) return setStatus("Open the account in tide before checking this draft.")
      const answer = await ask({ type: "askCheck", account, text })
      if (!answer) return setStatus("Couldn't reach tide.")
      if ("problem" in answer) return setStatus(answer.problem)
      setNotes(answer.notes)
      if (!answer.notes.length) setStatus("No notes on this draft.")
    } catch {
      setStatus("Couldn't reach tide.")
    } finally {
      setBusy(false)
    }
  }, [button])
  return (
    <div className="relative mr-2">
      <Button size="sm" variant="outline" onClick={check} disabled={busy}>
        {busy ? "Checking…" : "Check with tide"}
      </Button>
      <div className="absolute top-full right-0 z-50 mt-2 w-[min(300px,80vw)]" aria-live="polite">
        {status && (
          <button
            type="button"
            className="w-full rounded-xl bg-bg p-3 text-left text-sm text-fg shadow-menu"
            onClick={clear}
          >
            {status}
          </button>
        )}
        <CheckNotes notes={notes} onDismiss={dismiss} />
      </div>
    </div>
  )
}
