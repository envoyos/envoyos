import { Glass } from "@envoyos/glass-ui"
import { useLayoutEffect, useRef, useState } from "react"
import { DesktopIcon } from "./DesktopIcon.tsx"

/** @internal */
export interface Entry {
  name: string
  href: string
  id?: string | undefined
  src?: string | undefined
}

/** @internal */
export function Spotlight({ entries, close }: { entries: ReadonlyArray<Entry>; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [query, setQuery] = useState("")
  const term = query.trim().toLowerCase()
  const results = entries.filter((entry) => term ? entry.name.toLowerCase().includes(term) : entry.id)

  useLayoutEffect(() => {
    dialog.current?.showModal()
  }, [])

  return (
    <dialog
      ref={dialog}
      className="spotlight"
      data-grid={!term}
      aria-label="Open"
      onClose={close}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close()
      }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return

        event.preventDefault()
        const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("input, a"))
        const index = items.findIndex((item) => item === document.activeElement)
        const step = event.key === "ArrowDown" ? 1 : -1

        items[(index + step + items.length) % items.length]?.focus()
      }}
    >
      <Glass
        radius={27}
        bevel={10}
        tint="color-mix(in srgb,var(--color-popover) 72%,transparent)"
        fallback="var(--color-popover)"
        blur={28}
      >
        <div className="flex h-16 items-center gap-3 px-5">
          <svg
            aria-hidden="true"
            className="shrink-0 opacity-65"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <circle cx="10" cy="10" r="7.5" />
            <path d="m16 16 6 6" />
          </svg>
          <input
            autoFocus
            className="min-w-0 flex-1 outline-none!"
            aria-label="Find an app"
            placeholder="Spotlight Search"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing && results[0]) {
                location.assign(results[0].href)
              }
            }}
          />
          <button
            className="grid size-6 shrink-0 place-items-center rounded-full bg-current/10 hover:bg-current/20"
            aria-label="Close"
            onClick={() => dialog.current?.close()}
          >
            <svg
              aria-hidden="true"
              width="12"
              height="12"
              viewBox="0 0 12 12"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            >
              <path d="m2 2 8 8m0-8-8 8" />
            </svg>
          </button>
        </div>
      </Glass>
      <Glass className="mt-2" radius={22} bevel={7} blur={30} tint="var(--menu-tint)" fallback="var(--color-popover)">
        <div className="spot-results max-h-[min(365px,55dvh)] overflow-y-auto overscroll-contain p-2">
          {results.map(({ id, name, href, src }) => (
            <a
              className="flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm pointer-coarse:min-h-11"
              key={href}
              href={href}
            >
              {id ?
                (
                  <span className="size-6 shrink-0">
                    <DesktopIcon id={id} src={src} name={name} style="color" />
                  </span>
                ) :
                (
                  <svg
                    aria-hidden="true"
                    className="shrink-0 opacity-60"
                    width="24"
                    height="18"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.65"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M4 16 16 4M5 4h11v11" />
                  </svg>
                )}
              <span className="truncate">{name}</span>
            </a>
          ))}
          {!results.length && <p role="status" className="p-5 text-center text-fg-muted">No matching apps</p>}
        </div>
      </Glass>
    </dialog>
  )
}
