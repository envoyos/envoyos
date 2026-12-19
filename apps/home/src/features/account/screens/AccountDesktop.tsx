/**
 * Sign-in shares the device’s bundled wallpaper without opening a desktop session.
 * @stability unstable
 * @since 0.0.1
 */
import { previewState } from "@envoyos/react-host/Preview"
import { Effect, Fiber } from "effect"
import { useEffect, useState } from "react"

import { scenarios } from "../../../preview/AccountPreview.tsx"
import { Landscape } from "../../home/components/Wallpaper.tsx"
import { defaultScene, signInScene, type Wallpaper } from "../../home/model/gallery.ts"
import { packStorage } from "../../wallpapers/model/packCatalog.ts"
import { SignIn } from "./SignIn.tsx"

/** @internal */
export function AccountDesktop() {
  const previewOnly = [...new URLSearchParams(location.search).keys()].every((key) => key === "preview")
  const scenario = previewState("auth", scenarios, previewOnly)
  const localPreview = import.meta.env.DEV && location.hostname === "localhost"
  const preview = !!scenario || localPreview
  const selected = signInScene(preview)
  const [scene, setScene] = useState<Wallpaper>()

  useEffect(() => {
    if (selected.id === "still") return

    const task = Effect.runFork(
      packStorage(preview).get(selected.id).pipe(Effect.match({
        onFailure: () => setScene(defaultScene),
        onSuccess: (item) => setScene(item ? { ...selected, files: item.files } : defaultScene)
      }))
    )

    return () => {
      Effect.runFork(Fiber.interrupt(task))
    }
  }, [preview, selected])

  const wallpaper = selected.id === "still" ? selected : scene

  return (
    <div className="account-desktop relative isolate min-h-dvh">
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#14203a]" aria-hidden="true">
        {wallpaper && <Landscape scene={wallpaper} fit="Fill" paused={false} speed={75} muted="" />}
        <div className="absolute inset-0 bg-black/25" />
      </div>
      <SignIn scenario={scenario} localPreview={localPreview} />
    </div>
  )
}
