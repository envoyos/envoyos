/**
 * Local image uploads for shortcuts and backgrounds.
 * @stability unstable
 * @since 0.0.1
 */
import { useHomeScope } from "@envoyos/react-host/Preferences"
import { useAtomSet } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { FileInput } from "@envoyos/ui/file-input"
import { Label } from "@envoyos/ui/label"
import { Cause, Exit } from "effect"
import { useState } from "react"

import { preparePicture } from "../atoms/picture.ts"
import { picture } from "../model/artwork.ts"

/** @internal */
export function Picture({ id, preview, change }: { id: string; preview: boolean; change: (url: string) => void }) {
  const scope = useHomeScope()
  const [error, fail] = useState("")
  const [busy, setBusy] = useState(false)
  const target = id === "background" ? "wallpaper" : "icon"
  const prepare = useAtomSet(preparePicture(id), { mode: "promiseExit" })

  function save(value: string) {
    try {
      const storage = preview ? sessionStorage : localStorage
      if (value) storage.setItem("home.picture." + scope + "." + id, value)
      else storage.removeItem("home.picture." + scope + "." + id)
      change(value)
      fail("")
    } catch {
      fail("Unable to save. Try a smaller image or allow browser storage.")
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <Label className="relative overflow-hidden rounded-full surface-control px-3 py-1.5 font-medium focus-within:ring-2 focus-within:ring-accent-solid">
        {busy ? "Preparing…" : target === "icon" ? "Change icon" : "Upload photo"}
        <FileInput
          disabled={busy}
          aria-label={"Choose " + target}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
          accept="image/jpeg,image/png,image/webp"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ""

            if (!file) return

            setBusy(true)
            void prepare({ file, target }).then((exit) => {
              setBusy(false)
              if (Exit.isSuccess(exit)) return save(exit.value)

              const failure = Cause.squash(exit.cause)
              fail(typeof failure === "string" ? failure : "Couldn’t read this image.")
            })
          }}
        />
      </Label>
      {picture(id, preview, scope) && (
        <Button variant="ghost" disabled={busy} onClick={() => save("")}>Remove {target}</Button>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
