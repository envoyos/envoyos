import { Dialog } from "@envoyos/glass-ui"
import type { Scenarios } from "@envoyos/react-host/PreviewState"
import { useEffect, useState } from "react"
import { ThemeSwitch } from "../features/home/components/Controls.tsx"

export { previewState } from "@envoyos/react-host/PreviewState"

/** @internal */
export function PreviewPanel({ app, scenarios, state }: { app: string; scenarios: Scenarios; state: string }) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    function toggle(e: KeyboardEvent) {
      if (!(e.metaKey || e.ctrlKey) || e.key !== ".") return
      e.preventDefault()
      setOpen((value) => !value)
    }
    window.addEventListener("keydown", toggle)
    return () => window.removeEventListener("keydown", toggle)
  }, [])
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <div className="fixed right-1 bottom-1 max-md:bottom-24 z-10 opacity-0 hover:opacity-100 focus-within:opacity-100 pointer-coarse:bottom-24 pointer-coarse:opacity-75">
        <Dialog.Trigger aria-label="Preview controls" size="small">•••</Dialog.Trigger>
      </div>
      <Dialog.Popup>
        <Dialog.Title>{app} preview</Dialog.Title>
        <div className="max-h-[70dvh] overflow-auto">
          <div className="my-3 flex items-center justify-between">
            Appearance<ThemeSwitch />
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
        </div>
      </Dialog.Popup>
    </Dialog.Root>
  )
}
