/**
 * Sign-in shares the device’s bundled wallpaper without opening a desktop session.
 * @stability unstable
 * @since 0.0.1
 */
import { previewState } from "@envoyos/react-host/Preview"

import { previewApp, type Scenario, scenarios } from "../../../preview/scenarios.ts"
import { SetupBackdrop } from "../../setup/components/SetupBackdrop.tsx"
import { SignIn } from "./SignIn.tsx"

/** @internal */
export function AccountDesktop() {
  const previewOnly = [...new URLSearchParams(location.search).keys()].every((key) => key === "preview")
  // The gate returns one of the names it was given.
  const scenario = previewState(previewApp, scenarios, previewOnly) as Scenario | null
  const localPreview = import.meta.env.DEV && location.hostname === "localhost"
  const preview = !!scenario || localPreview

  return (
    <div className="account-desktop relative isolate min-h-dvh">
      <SetupBackdrop preview={preview} />
      <SignIn scenario={scenario} localPreview={localPreview} />
    </div>
  )
}
