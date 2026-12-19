/**
 * Sign-in shares the device’s bundled wallpaper without opening a desktop session.
 * @stability unstable
 * @since 0.0.1
 */
import { previewState } from "@envoyos/react-host/Preview"

import { scenarios } from "../../../preview/AccountPreview.tsx"
import { Landscape } from "../../home/components/Wallpaper.tsx"
import { signInScene } from "../../home/model/gallery.ts"
import { SignIn } from "./SignIn.tsx"

/** @internal */
export function AccountDesktop() {
  const previewOnly = [...new URLSearchParams(location.search).keys()].every((key) => key === "preview")
  const scenario = previewState("auth", scenarios, previewOnly)
  const localPreview = import.meta.env.DEV && location.hostname === "localhost"
  const scene = signInScene(!!scenario || localPreview)

  return (
    <div className="account-desktop relative isolate min-h-dvh">
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#14203a]" aria-hidden="true">
        <Landscape scene={scene} fit="Fill" paused={false} speed={75} muted="" />
        <div className="absolute inset-0 bg-black/25" />
      </div>
      <SignIn scenario={scenario} localPreview={localPreview} />
    </div>
  )
}
