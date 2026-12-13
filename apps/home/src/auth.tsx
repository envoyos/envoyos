/**
 * Start the Home sign-in page in preview or live mode.
 * @stability unstable
 * @since 0.0.1
 */
import "@envoyos/ui/system.css"
import "./features/account/screens/account.css"
import { previewState } from "@envoyos/ui/preview"
import { initializeTheme } from "@envoyos/ui/theme"
import { Effect } from "effect"
import { createRoot } from "react-dom/client"

import { Preview, scenarios } from "./preview/AccountPreview.tsx"

initializeTheme()

const previewOnly = [...new URLSearchParams(location.search).keys()].every((key) => key === "preview")
const state = previewState("auth", scenarios, previewOnly)

if (state) {
  createRoot(document.getElementById("root")!).render(<Preview scenario={state} />)
} else if (import.meta.env.DEV && location.hostname === "localhost") {
  createRoot(document.getElementById("root")!).render(
    <main className="grid min-h-dvh place-items-center">
      <a href="?preview">Preview Account</a>
    </main>
  )
} else {
  Effect.runFork(Effect.promise(() => import("./features/account/account.ts")))
}
