/**
 * Keyboard-accessible destination picker.
 * @stability unstable
 * @since 0.0.1
 */
import { useDebouncedValue } from "@tanstack/react-pacer"
import { type RefObject, useState } from "react"

import { Button } from "./button.tsx"
import { Input } from "./input.tsx"

/**
 * Only pass destinations already authorized for this host.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Launcher(
  { dialog, entries }: {
    dialog: RefObject<HTMLDialogElement | null>
    entries: ReadonlyArray<{ name: string; href: string }>
  }
) {
  const [query, setQuery] = useState("")
  const [term] = useDebouncedValue(query, { wait: 90 })
  const matches = entries.filter((entry) => entry.name.toLowerCase().includes(term.trim().toLowerCase()))

  return (
    <dialog
      className="m-auto w-[min(30rem,92vw)] rounded-xl bg-popover p-3 text-left text-fg shadow-overlay backdrop:bg-black/40"
      ref={dialog}
      aria-label="Open"
      onClose={() => setQuery("")}
    >
      <Input
        autoFocus
        aria-label="Find an app"
        placeholder="Find an app"
        value={query}
        onChange={(event) => setQuery(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault()
            dialog.current?.querySelector("a")?.focus()
          }
          if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            const match = entries.find((entry) => entry.name.toLowerCase().includes(query.trim().toLowerCase()))

            if (match) location.assign(match.href)
          }
        }}
      />
      <div className="my-2 grid gap-1 text-sm">
        {matches.map((entry) => (
          <a className="rounded-md px-3 py-2.5 hover:bg-hover focus-ring" key={entry.href} href={entry.href}>
            {entry.name}
          </a>
        ))}
        {!matches.length && <p role="status">No matches</p>}
      </div>
      <Button variant="ghost" size="sm" onClick={() => dialog.current?.close()}>Close</Button>
    </dialog>
  )
}
