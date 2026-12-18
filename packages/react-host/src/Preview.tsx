/**
 * Local preview controls. Each app owns its states and fixtures.
 * @stability unstable
 * @since 0.0.1
 */
import { useEffect, useRef } from "react"

import { CheckIcon, SlidersHorizontalIcon, XIcon } from "@envoyos/ui/icons"
import { ThemeSwitch } from "@envoyos/ui/theme"

type Scenarios = Readonly<Record<string, string>>

/**
 * Activate only on loopback. Real handoffs always take precedence over a saved scenario.
 * @category previews
 * @stability unstable
 * @since 0.0.1
 */
export function previewState(app: string, scenarios: Scenarios, routes = false, previewFragment = false) {
  const { hostname, hash, search, pathname } = location
  if (hostname !== "localhost" && !hostname.endsWith(".localhost")) return null

  const parameters = new URLSearchParams(search)
  const requested = parameters.get("preview")
  const key = "workspace:preview:" + app

  const exit = hash && !(previewFragment && requested !== null) ||
    !routes && (pathname !== "/" || [...parameters.keys()].some((name) => name !== "preview")) ||
    requested === "off"
  let state = requested

  try {
    if (exit) sessionStorage.removeItem(key)
    else state ??= sessionStorage.getItem(key)
  } catch {
    // Browsers which disable storage can still use explicit preview URLs.
  }

  if (exit || state === null) return null

  const selected = Object.hasOwn(scenarios, state) ? state : Object.keys(scenarios)[0]!

  try {
    sessionStorage.setItem(key, selected)
  } catch {
    return selected
  }

  return selected
}

/**
 * Switch scenarios by reloading the app so in-memory fixture edits never leak between them.
 * @category previews
 * @stability unstable
 * @since 0.0.1
 */
export function PreviewPanel({ app, scenarios, state }: { app: string; scenarios: Scenarios; state: string }) {
  const panel = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const toggle = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key !== ".") return
      event.preventDefault()
      if (panel.current?.open) panel.current.close()
      else panel.current?.showModal()
    }

    window.addEventListener("keydown", toggle)
    return () => window.removeEventListener("keydown", toggle)
  }, [])

  return (
    <>
      <button
        type="button"
        aria-label="Preview controls"
        className="fixed right-4 bottom-4 z-50 inline-flex items-center gap-2 rounded-full bg-popover px-3 py-2 text-xs font-medium text-fg-muted shadow-menu hover:text-fg focus-ring"
        onClick={() => panel.current?.showModal()}
      >
        <SlidersHorizontalIcon size={14} />
        <span className="sr-only">Preview </span>
        {scenarios[state]}
      </button>
      <dialog
        ref={panel}
        aria-label={app + " preview"}
        className="popup-surface fixed inset-y-0 mr-2 ml-auto h-[calc(100dvh-1rem)] max-h-none w-[min(20rem,94vw)] rounded-xl border border-hairline bg-popover p-4 text-left text-sm text-fg shadow-overlay backdrop:bg-black/25"
        onClick={(event) => {
          if (
            event.target === event.currentTarget && event.clientX < event.currentTarget.getBoundingClientRect().left
          ) panel.current?.close()
        }}
      >
        <header className="mb-5 flex items-center justify-between">
          <h2 className="font-semibold">{app} preview</h2>
          <button
            type="button"
            aria-label="Close preview controls"
            className="rounded-md p-2 hover:bg-hover active:bg-pressed focus-ring"
            onClick={() => panel.current?.close()}
          >
            <XIcon size={16} />
          </button>
        </header>
        <div className="mb-5 flex items-center justify-between border-b border-hairline pb-4 text-fg-muted">
          Appearance<ThemeSwitch className="w-28" />
        </div>
        <h3 className="mb-2 text-xs font-medium text-fg-subtle">Scenario</h3>
        {Object.entries(scenarios).map(([key, label]) => (
          <a
            key={key}
            href={"?preview=" + key}
            aria-current={key === state ? "page" : undefined}
            className="flex items-center justify-between rounded-md px-2.5 py-2 hover:bg-hover active:bg-pressed aria-current:bg-selected aria-current:text-ink focus-ring"
          >
            {label}
            {key === state && <CheckIcon size={15} />}
          </a>
        ))}
        <footer className="mt-5 flex justify-between border-t border-hairline pt-4 text-xs text-fg-muted">
          <a className="rounded-sm p-2 hover:bg-hover focus-ring" href={"?preview=" + state}>Reset</a>
          <a className="rounded-sm p-2 hover:bg-hover focus-ring" href="?preview=off">Exit preview</a>
        </footer>
      </dialog>
    </>
  )
}
