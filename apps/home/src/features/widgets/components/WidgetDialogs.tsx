/**
 * The desktop's widget messages and dialogs. The editor loads on first use. Configure stays on the landing: it holds
 * the kit form controls the sign-in page shares, and splitting them out leaves `/auth` more files than its budget.
 * @stability unstable
 * @since 0.0.1
 */
import { lazy, Suspense, useEffect } from "react"

import { type Draft, templates } from "../../home/model/templates.ts"
import type { DesktopBoard } from "../hooks/useBoard.ts"
import { Configure } from "./WidgetConfigure.tsx"

const WidgetEditor = lazy(() =>
  import("../../home/components/WidgetEditor.tsx").then((module) => ({ default: module.WidgetEditor }))
)

/** @internal */
export function WidgetDialogs({ board }: { board: DesktopBoard }) {
  const { selectedTile, message, notify } = board
  const entry = board.original(board.draft)
  const kind = Object.keys(templates).find((k) => k === board.draft) as Draft["kind"] | undefined
  const draft = entry?.source === "personal" ? entry.widget : kind ? { kind } : undefined
  useEffect(() => {
    if (!message) return
    const id = setTimeout(() => notify(""), 2600)
    return () => clearTimeout(id)
  }, [message, notify])
  return (
    <>
      {message && !board.editing && !board.builder && (
        <div
          role="status"
          className="pointer-events-none absolute inset-x-0 bottom-36 z-50 mx-auto w-fit max-w-[90%] rounded-full bg-panel px-4 py-2 shadow-menu"
        >
          {message}
        </div>
      )}
      {selectedTile && <Configure key={selectedTile.id} board={board} initial={selectedTile} />}
      {draft && (
        <Suspense fallback={null}>
          <WidgetEditor
            draft={draft}
            save={(widget) => {
              board.enable()
              board.classic.save(widget)
              board.notify(widget.name + " saved")
            }}
            close={() => board.edit("")}
            remove={board.classic.remove}
          />
        </Suspense>
      )}
    </>
  )
}
