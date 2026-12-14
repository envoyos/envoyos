/**
 * Search Home and open a matching app or activity.
 * @stability unstable
 * @since 0.0.1
 */
import { Dialog, SearchField } from "@envoyos/glass-ui"
import { useState } from "react"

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
  const [query, setQuery] = useState("")
  const term = query.trim().toLowerCase()
  const results = entries.filter((entry) => term ? entry.name.toLowerCase().includes(term) : entry.id)

  return (
    <Dialog.Root
      defaultOpen
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <Dialog.Popup
        aria-label="Open"
        initialFocus={() => document.getElementById("spotlight-search")}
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
        <div className="mr-8">
          <SearchField
            id="spotlight-search"
            aria-label="Find an app"
            placeholder="Spotlight Search"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onValueChange={setQuery}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing && results[0]) {
                location.assign(results[0].href)
              }
            }}
          />
        </div>
        <div data-grid={!term} className="spot-results max-h-[min(365px,55dvh)] overflow-y-auto overscroll-contain">
          {results.map(({ id, name, href, src }) => (
            <a
              className="flex min-h-10 items-center gap-3 px-2 text-sm hover:underline pointer-coarse:min-h-11"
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
      </Dialog.Popup>
    </Dialog.Root>
  )
}
