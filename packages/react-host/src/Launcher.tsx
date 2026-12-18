/**
 * Keyboard-accessible destination picker.
 * @stability unstable
 * @since 0.0.1
 */
import { ArrowUpRight, Search, type SystemIcon, X } from "@envoyos/ui/icons"
import { useDebouncedValue } from "@tanstack/react-pacer"
import { type RefObject, useState } from "react"
import { AppMark } from "./AppLabel.tsx"

import { Button } from "@envoyos/ui/button"

/**
 * Only pass destinations already authorized for this host.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Launcher(
  { dialog, entries, onClose, actions = [], placeholder }: {
    placeholder?: string
    actions?: ReadonlyArray<{ name: string; run: () => void }>
    onClose?: () => void
    dialog: RefObject<HTMLDialogElement | null>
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
  const [query, setQuery] = useState("")
  const [term] = useDebouncedValue(query, { wait: 90 })
  const commands = actions.filter((action) => action.name.toLowerCase().includes(term.trim().toLowerCase()))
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
    <dialog
      className="popup-surface mx-auto mt-[13dvh] mb-auto w-[min(45rem,92vw)] rounded-xl bg-popover text-left text-fg shadow-overlay h-[min(30rem,74dvh)] overflow-hidden open:flex open:flex-col backdrop:bg-black/20"
      ref={dialog}
      aria-label="Open"
      onClose={() => {
        setQuery("")
        onClose?.()
      }}
      onKeyDown={(event) => {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return

        event.preventDefault()
        const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("input, a, [data-command]"))
        const index = items.indexOf(document.activeElement as HTMLElement)
        const step = event.key === "ArrowDown" ? 1 : -1

        items[(index + step + items.length) % items.length]?.focus()
      }}
    >
      <div className="flex items-center gap-2 shrink-0 px-4 h-12 border-b border-hairline">
        <Search size={18} className="text-fg-muted" />
        <input
          autoFocus
          className="min-w-0 flex-1 text-[13px] pointer-coarse:text-base outline-none placeholder:text-fg-subtle"
          aria-label={placeholder ?? "Find an app"}
          placeholder={placeholder ?? (actions.length ? "Search apps, activity and actions…" : "Find an app…")}
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              const match = results(query)[0]

              if (match) {
                const anchor = Array.from(dialog.current?.querySelectorAll("a") ?? [])
                  .find((item) => item.getAttribute("href") === match.href)
                if (anchor) anchor.click()
                else location.assign(match.href)
              } else actions.find((action) => action.name.toLowerCase().includes(query.trim().toLowerCase()))?.run()
            }
          }}
        />
        <Button variant="ghost" size="icon-xs" aria-label="Close" onClick={() => dialog.current?.close()}>
          <X />
        </Button>
      </div>
      <div className="grid min-h-0 content-start gap-1 overflow-y-auto overscroll-contain p-1.5 text-[13px]">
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
        {commands.length > 0 && <h3 className="px-3 pt-3 pb-1 text-xs font-medium text-fg-muted">Actions</h3>}
        {commands.map((action) => (
          <button
            data-command
            key={action.name}
            className="flex min-h-9 items-center justify-between rounded-md px-3 hover:bg-hover focus-visible:bg-hover focus-ring"
            onClick={action.run}
          >
            {action.name}
            <span aria-hidden className="text-fg-subtle">↵</span>
          </button>
        ))}
        {!commands.length && !matches.length && (
          <p className="p-6 text-center text-fg-muted" role="status">
            {placeholder ? "No results" : "No matching apps"}
          </p>
        )}
      </div>
    </dialog>
  )
}
