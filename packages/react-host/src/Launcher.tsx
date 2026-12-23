/**
 * Keyboard-accessible destination picker.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Dialog, DialogContent } from "@envoyos/ui/dialog"
import { ArrowUpRight, Search, type SystemIcon, X } from "@envoyos/ui/icons"
import { InputGroupInput } from "@envoyos/ui/input"
import { useDebouncedValue } from "@tanstack/react-pacer"
import { type RefObject, useImperativeHandle, useRef, useState } from "react"
import { flushSync } from "react-dom"

import { AppMark } from "./AppLabel.tsx"

/**
 * Open or dismiss the launcher from host commands and shortcuts.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface LauncherHandle {
  readonly open: boolean
  readonly showModal: () => void
  readonly close: () => void
}

/**
 * Only pass destinations already authorized for this host. `label` names the dialog, `empty` says what to try when
 * nothing matches the query, and `count` is what a screen reader hears as the matches change.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Launcher(
  {
    dialog,
    entries,
    onClose,
    actions = [],
    placeholder,
    label = "Search apps",
    empty = (query) => "No apps match “" + query + "”.",
    count = (results) => results === 1 ? "1 result" : results + " results"
  }: {
    placeholder?: string
    label?: string
    empty?: (query: string) => string
    count?: (results: number) => string
    actions?: ReadonlyArray<{ name: string; run: () => void }>
    onClose?: () => void
    dialog: RefObject<LauncherHandle | null>
    entries: ReadonlyArray<
      {
        name: string
        href: string
        section?: string
        keywords?: string
        icon?: SystemIcon | undefined
        app?: string | undefined
      }
    >
  }
) {
  const [open, setOpen] = useState(false)
  const resultsList = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState("")
  const [term, debouncer] = useDebouncedValue(query, { wait: 90 })
  const commands = actions.filter((action) => action.name.toLowerCase().includes(term.trim().toLowerCase()))

  function close() {
    if (!open) return

    setOpen(false)
    setQuery("")
    onClose?.()
  }

  useImperativeHandle(dialog, () => ({ open, showModal: () => setOpen(true), close }))

  function results(value: string) {
    const needle = value.trim().toLowerCase()
    const direct = entries.filter((entry) => entry.name.toLowerCase().includes(needle))
    const words = needle.split(/\s+/)
    const related = entries.filter((entry) => {
      const terms = [entry.section, entry.name, entry.keywords].join(" ").toLowerCase()
      return words.every((word) => terms.includes(word))
    })

    const unique = new Map<string, typeof entries[number]>()
    for (const entry of [...direct, ...related]) {
      if (!unique.has(entry.href)) unique.set(entry.href, entry)
    }

    return [...unique.values()]
  }

  const matches = results(term)

  return (
    <Dialog
      open={open}
      presentation="dialog"
      onOpenChange={(next) => {
        if (!next) close()
      }}
    >
      <DialogContent
        aria-label={label}
        showClose={false}
        morph={false}
        className="mt-[13dvh] w-[min(45rem,92vw)] rounded-xl bg-popover text-left"
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return

          event.preventDefault()
          const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("input, a, [data-command]"))
          const index = items.indexOf(document.activeElement as HTMLElement)
          const step = event.key === "ArrowDown" ? 1 : -1

          items[(index + step + items.length) % items.length]?.focus()
        }}
      >
        <div className="flex max-h-[min(30rem,74dvh)] min-h-0 flex-col">
          <div className="flex items-center gap-2 shrink-0 px-4 h-12 border-b border-hairline">
            <Search size={18} className="text-fg-muted" />
            <InputGroupInput
              autoFocus
              className="min-w-0 flex-1 text-[13px] pointer-coarse:text-base outline-none placeholder:text-fg-subtle"
              aria-label={placeholder ?? "Find an app"}
              placeholder={placeholder ?? (actions.length ? "Search apps, activity and actions…" : "Find an app…")}
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || event.nativeEvent.isComposing) return

                // Show the typed query's results before opening the first, so Enter opens a shown entry through
                // its own link.
                flushSync(() => debouncer.flush())

                const match = results(query)[0]
                const anchor = match &&
                  Array.from(resultsList.current?.querySelectorAll("a") ?? []).find((item) =>
                    item.getAttribute("href") === match.href
                  )

                if (anchor) anchor.click()
                else if (match) location.assign(match.href)
                else actions.find((action) => action.name.toLowerCase().includes(query.trim().toLowerCase()))?.run()
              }}
            />
            <Button variant="ghost" size="icon-xs" aria-label="Close" onClick={close}>
              <X />
            </Button>
          </div>
          <div
            ref={resultsList}
            className="grid min-h-0 content-start gap-1 overflow-y-auto overscroll-contain p-1.5 text-[13px]"
          >
            {matches.map((entry) => {
              const Icon = entry.icon

              return (
                <a
                  className="flex items-center gap-2.5 rounded-md px-3 min-h-9 pointer-coarse:min-h-11 hover:bg-hover active:bg-pressed focus-visible:bg-hover focus-ring"
                  key={entry.href}
                  href={entry.href}
                >
                  {entry.app ? <AppMark app={entry.app} /> : Icon && <Icon size={17} className="text-fg-muted" />}
                  <span className="truncate">{entry.name}</span>
                  <span className="ml-auto truncate text-xs text-fg-muted">{entry.section}</span>
                  <ArrowUpRight size={15} className="shrink-0 text-fg-subtle" />
                </a>
              )
            })}
            {commands.length > 0 && <h2 className="px-3 pt-3 pb-1 text-xs font-medium text-fg-muted">Actions</h2>}
            {commands.map((action) => (
              <Button
                variant="unstyled"
                size="custom"
                data-command
                key={action.name}
                className="flex min-h-9 items-center justify-between rounded-md px-3 hover:bg-hover focus-visible:bg-hover focus-ring"
                onClick={action.run}
              >
                {action.name}
                <span aria-hidden className="text-fg-subtle">↵</span>
              </Button>
            ))}
            {!commands.length && !matches.length && (
              <p className="p-6 text-center text-fg-muted wrap-anywhere">
                {term.trim() ? empty(term.trim()) : "Nothing to open yet."}
              </p>
            )}
            <p className="sr-only" role="status">
              {!term.trim()
                ? ""
                : matches.length + commands.length
                ? count(matches.length + commands.length)
                : empty(term.trim())}
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
