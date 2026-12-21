/**
 * Start the share host in preview or live mode.
 * @stability unstable
 * @since 0.0.1
 */
import "./styles.css"
import { previewState } from "@envoyos/react-host/Preview"
import { initializeTheme } from "@envoyos/ui/theme-preference"
import { Effect } from "effect"
import { createRoot } from "react-dom/client"

import { Preview, scenarios } from "./preview/Preview.tsx"

initializeTheme()

const state = previewState("share", scenarios)

if (state) {
  createRoot(document.getElementById("root")!).render(<Preview scenario={state} />)
} else if (import.meta.env.DEV && location.hostname === "localhost") {
  createRoot(document.getElementById("root")!).render(
    <main className="grid min-h-dvh place-items-center">
      <a href="?preview">Preview Share</a>
    </main>
  )
} else {
  Effect.runFork(Effect.promise(() => import("./features/share/share.ts")))
}
