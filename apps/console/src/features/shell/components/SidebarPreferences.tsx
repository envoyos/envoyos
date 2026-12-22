/**
 * Account sidebar preferences.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@envoyos/ui/dialog"
import { IconButton } from "@envoyos/ui/icon-button"
import { CaretRightIcon, EyeIcon, EyeOffIcon, StarIcon, X } from "@envoyos/ui/icons"
import { ReorderList } from "@envoyos/ui/reorder-list"
import { SearchField } from "@envoyos/ui/search-field"
import { useState } from "react"

import type { useSidebar } from "../hooks/useSidebar.ts"

/**
 * The dialog that reorders, hides and pins sidebar pages for the account.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SidebarPreferences({ open, setOpen, sidebar }: {
  open: boolean
  setOpen: (open: boolean) => void
  sidebar: ReturnType<typeof useSidebar>
}) {
  const { layout, movePages, setOrder, favorites, pin, visible, save, reset } = sidebar
  const [opened, setOpened] = useState<Array<string>>([])
  const [term, setTerm] = useState("")
  const query = term.trim().toLowerCase()
  const sections = layout.filter(({ name, entries }) =>
    name.toLowerCase().includes(query) || entries.some(([, label]) => label.toLowerCase().includes(query))
  )

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setTerm("")
      }}
    >
      <DialogContent showClose={false} morph={false} className="w-[min(480px,calc(100%-2rem))]">
        <div className="flex flex-col min-h-0 h-[min(560px,85dvh)]">
          <header className="flex items-center justify-between px-5 pt-4 pb-2">
            <DialogTitle className="text-[15px] font-semibold">Customize sidebar</DialogTitle>
            <IconButton
              aria-label="Close customization"
              onClick={() => {
                setTerm("")
                setOpen(false)
              }}
            >
              <X size={15} />
            </IconButton>
          </header>
          <div className="mx-4 mb-2">
            <SearchField
              autoFocus
              placeholder="Find a page or section"
              aria-label="Find a page or section"
              value={term}
              onValueChange={setTerm}
            />
          </div>
          <p className="px-5 py-1 text-xs text-fg-muted">
            {query ? "Clear search to reorder." : "Drag a handle or focus it and use ↑ or ↓ to reorder."}
          </p>
          <div className="min-h-0 flex-1 overflow-auto px-3 pb-3">
            <ReorderList
              label="Sections"
              values={sections.map(({ name }) => name)}
              name={(name) => name}
              change={(next) => setOrder(next.join(","))}
            >
              {(name, handle) => {
                const entries = sections.find((section) => section.name === name)?.entries ?? []
                const byKey = new Map(entries.map((entry) => [entry[0], entry]))
                const matches = entries.filter(([, label]) =>
                  name.toLowerCase().includes(query) || label.toLowerCase().includes(query)
                )
                const open = !!query || opened.includes(name)

                return (
                  <div className="py-0.5">
                    <div className="flex items-center gap-1 rounded-md px-1 hover:bg-hover">
                      {!query && handle}
                      <button
                        type="button"
                        className="flex h-10 min-w-0 flex-1 items-center gap-2 text-[13px] font-medium"
                        aria-expanded={open}
                        disabled={!!query}
                        onClick={() => setOpened(open ? opened.filter((id) => id !== name) : [...opened, name])}
                      >
                        <CaretRightIcon size={12} className={open ? "rotate-90 text-icon" : "text-icon"} />
                        {name}
                        <span className="ml-auto mr-2 text-xs text-fg-muted tabular-nums">{matches.length}</span>
                      </button>
                    </div>
                    {open && (
                      <div className="ml-4 border-l border-hairline pl-2">
                        <ReorderList
                          label={name + " pages"}
                          values={matches.map(([id]) => id)}
                          change={(next) => movePages(name, next)}
                          name={(id) => byKey.get(id)?.[1] ?? id}
                        >
                          {(id, grip) => {
                            const entry = byKey.get(id)
                            if (!entry) return null

                            const [key, label, Icon] = entry
                            const pinned = favorites.includes(key)
                            const shown = visible.includes(key)

                            return (
                              <div className="flex h-9 items-center gap-1 rounded-md px-1 hover:bg-hover">
                                {!query && grip}
                                <Icon size={15} className="text-icon" />
                                <span className="ml-1 flex-1 truncate text-[13px]">{label}</span>
                                {pinned && (
                                  <IconButton
                                    aria-label={"Unpin " + label}
                                    aria-pressed={pinned}
                                    onClick={() => pin(key, label)}
                                  >
                                    <StarIcon size={14} fill="currentColor" />
                                  </IconButton>
                                )}
                                {!pinned && (
                                  <IconButton
                                    aria-label={(shown ? "Hide " : "Show ") + label}
                                    aria-pressed={shown}
                                    onClick={() =>
                                      save(shown ? visible.filter((value) => value !== key) : [...visible, key])}
                                  >
                                    {shown ? <EyeIcon size={15} /> : <EyeOffIcon size={15} />}
                                  </IconButton>
                                )}
                              </div>
                            )
                          }}
                        </ReorderList>
                      </div>
                    )}
                  </div>
                )
              }}
            </ReorderList>
            {!sections.length && <p className="p-5 text-center text-fg-muted">No matching pages</p>}
          </div>
          <footer className="flex justify-between border-t border-hairline px-4 py-3">
            <Button variant="ghost" size="sm" onClick={reset}>Restore defaults</Button>
            <Button
              size="sm"
              onClick={() => {
                setTerm("")
                setOpen(false)
              }}
            >
              Done
            </Button>
          </footer>
        </div>
      </DialogContent>
    </Dialog>
  )
}
