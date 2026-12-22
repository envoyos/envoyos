/**
 * Sign-in shares the device’s bundled wallpaper without opening a desktop session.
 * @stability unstable
 * @since 0.0.1
 */
import { previewState } from "@envoyos/react-host/Preview"
import { lazy, Suspense } from "react"

import { scenarios } from "../../../preview/accountScenarios.ts"
import { SignIn } from "./SignIn.tsx"

// The wallpaper player is desktop code. Sign-in renders its form first and paints the wallpaper when it arrives.
const SignInWallpaper = lazy(() =>
  import("../components/SignInWallpaper.tsx").then((module) => ({ default: module.SignInWallpaper }))
)

/** @internal */
export function AccountDesktop() {
  const previewOnly = [...new URLSearchParams(location.search).keys()].every((key) => key === "preview")
  const scenario = previewState("auth", scenarios, previewOnly)
  const localPreview = import.meta.env.DEV && location.hostname === "localhost"
  const preview = !!scenario || localPreview

  return (
    <div className="account-desktop relative isolate min-h-dvh">
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#14203a]" aria-hidden="true">
        <Suspense fallback={null}>
          <SignInWallpaper preview={preview} />
        </Suspense>
        <div className="absolute inset-0 bg-black/25" />
      </div>
      <SignIn scenario={scenario} localPreview={localPreview} />
    </div>
  )
}
