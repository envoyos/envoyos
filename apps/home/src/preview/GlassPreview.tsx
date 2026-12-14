import { Glass } from "@envoyos/glass-ui"
import type { Scenarios } from "@envoyos/react-host/PreviewState"
import { useEffect, useRef } from "react"
import { ThemeSwitch } from "../features/home/components/Controls.tsx"

export { previewState } from "@envoyos/react-host/PreviewState"

/** @internal */
export function PreviewPanel({ app, scenarios, state }: { app: string; scenarios: Scenarios; state: string }) {
  const panel = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    function toggle(e: KeyboardEvent) {
      if (!(e.metaKey || e.ctrlKey) || e.key !== ".") return
      e.preventDefault()
      if (panel.current?.open) panel.current.close()
      else panel.current?.showModal()
    }
    window.addEventListener("keydown", toggle)
    return () => window.removeEventListener("keydown", toggle)
  }, [])
  return (
    <>
      <button
        aria-label="Preview controls"
        title="Preview controls"
        onClick={() => panel.current?.showModal()}
        className="fixed right-1 bottom-1 z-10 grid size-7 place-items-center rounded-full bg-black/30 text-white opacity-0 hover:opacity-100 focus-visible:opacity-100 pointer-coarse:bottom-24 pointer-coarse:opacity-75"
      >
        •••
      </button>
      <dialog
        aria-label={app + " preview"}
        ref={panel}
        className="fixed inset-0 m-auto w-72 overflow-visible rounded-3xl bg-transparent text-fg shadow-2xl backdrop:bg-black/20"
        onClick={(e) => {
          if (e.target === panel.current) {
            panel.current.close()
          }
        }}
      >
        <Glass
          tint="color-mix(in srgb,var(--color-popover) 86%, transparent)"
          fallback="var(--color-popover)"
          className="max-h-[90dvh] overflow-auto p-4 text-[13px]"
        >
          <header className="flex items-center justify-between font-semibold">
            {app} preview<button
              className="size-6 rounded-full bg-hover"
              onClick={() => panel.current?.close()}
              aria-label="Close preview controls"
            >
              ×
            </button>
          </header>
          <div className="my-3 flex items-center justify-between">
            Appearance<ThemeSwitch className="w-28" />
          </div>
          {Object.entries(scenarios).map(([key, label]) => (
            <a
              className="block rounded-lg px-2 py-1.5 hover:bg-hover aria-current:bg-accent-solid aria-current:text-white"
              href={"?preview=" + key}
              key={key}
              aria-current={state === key ? "page" : undefined}
            >
              {label}
            </a>
          ))}
          <footer className="mt-3 flex justify-between text-accent">
            <a href={"?preview=" + state}>Reset</a>
            <a href="?preview=off">Exit preview</a>
          </footer>
        </Glass>
      </dialog>
    </>
  )
}
