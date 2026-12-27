/**
 * The setup over the owner's wallpaper.
 * @stability unstable
 * @since 0.0.1
 */
import { origins } from "@envoyos/react/Branding"
import { useEffect } from "react"

import { SetupBackdrop } from "../components/SetupBackdrop.tsx"
import { SetupWizard } from "./SetupWizard.tsx"

/**
 * `onDone` opens the desktop.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SetupPage({ preview, onDone }: { readonly preview: boolean; readonly onDone: () => void }) {
  useEffect(() => {
    document.title = "Set up"
  }, [])

  return (
    <div className="relative isolate min-h-dvh">
      <SetupBackdrop preview={preview} />
      <SetupWizard onDone={onDone} backups={origins("home").console + "/backups"} />
    </div>
  )
}
