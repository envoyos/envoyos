/**
 * The setup over the owner's wallpaper.
 * @stability unstable
 * @since 0.0.1
 */
import { type ReactNode, useEffect } from "react"

import { SetupBackdrop } from "../components/SetupBackdrop.tsx"

/**
 * The page around the setup. The wallpaper shows at once, before the session is read. A message in the setup's place
 * covers it, so its text stays readable.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SetupPage({ preview, children }: { readonly preview: boolean; readonly children: ReactNode }) {
  useEffect(() => {
    document.title = "Set up"
  }, [])

  return (
    <div className="relative isolate min-h-dvh [&>main:not([data-setup])]:bg-bg">
      <SetupBackdrop preview={preview} />
      {children}
    </div>
  )
}
