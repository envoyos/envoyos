/**
 * Per-browser sidebar preferences.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { X } from "@envoyos/ui/icons"
import { type RefObject, useState } from "react"

import { groups, type Page } from "../model/pages.ts"

/**
 * Start with daily destinations. All other pages remain searchable.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const defaults: ReadonlyArray<Page> = [
  "overview",
  "inbox",
  "activity",
  "applications",
  "deployments",
  "workflows",
  "runs",
  "queues",
  "storage",
  "agents",
  "usage",
  "accounts",
  "logs",
  "traces",
  "incidents"
]

/**
 * Keep visibility separate from access and pinned shortcuts.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SidebarPreferences(
  { dialog, visible, save }: {
    dialog: RefObject<HTMLDialogElement | null>
    visible: ReadonlyArray<string>
    save: (value: string) => void
  }
) {
  const [term, setTerm] = useState("")
  const query = term.trim().toLowerCase()

  return (
    <dialog
      ref={dialog}
      aria-label="Customize sidebar"
      onClose={() => setTerm("")}
      className="m-auto w-[min(440px,94vw)] h-[min(640px,85dvh)] open:flex open:flex-col overflow-hidden rounded-xl border border-hairline bg-popover text-fg shadow-overlay backdrop:bg-black/25"
    >
      <header className="flex items-center justify-between px-5 pt-4 pb-2">
        <h2 className="text-sm font-semibold">Customize sidebar</h2>
        <Button variant="ghost" size="icon-xs" aria-label="Close customization" onClick={() => dialog.current?.close()}>
          <X size={15} />
        </Button>
      </header>
      <input
        autoFocus
        className="mx-4 mb-2 rounded-md border border-hairline bg-field px-3 py-2 text-[13px]"
        placeholder="Find a page"
        aria-label="Find a page"
        value={term}
        onChange={(event) => setTerm(event.target.value)}
      />
      <div className="min-h-0 flex-1 overflow-auto px-3 pb-3">
        {groups.map(([group, items]) => {
          const matches = items.filter(([key, label]) => key !== "settings" && label.toLowerCase().includes(query))
          if (!matches.length) return null

          return (
            <fieldset key={group} className="mt-3">
              <legend className="px-2 mb-1 text-xs text-fg-muted">{group}</legend>
              {matches.map(([key, label, Icon]) => {
                const shown = visible.includes(key)

                return (
                  <label
                    key={key}
                    className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-2 hover:bg-hover"
                  >
                    <Icon size={16} className="text-icon" />
                    {label}
                    <input
                      type="checkbox"
                      className="ml-auto size-4 accent-accent-solid"
                      checked={shown}
                      onChange={() => save((shown ? visible.filter((id) => id !== key) : [...visible, key]).join(","))}
                    />
                  </label>
                )
              })}
            </fieldset>
          )
        })}
        <p className="hidden only:block p-5 text-center text-fg-muted">No matching pages</p>
      </div>
      <footer className="flex justify-between border-t border-hairline px-4 py-3">
        <Button variant="ghost" size="sm" onClick={() => save(defaults.join(","))}>Restore defaults</Button>
        <Button size="sm" onClick={() => dialog.current?.close()}>Done</Button>
      </footer>
    </dialog>
  )
}
