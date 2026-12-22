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

import { useShareState } from "./features/share/hooks/useShareState.ts"
import { ShareScreen } from "./features/share/screens/ShareScreen.tsx"
import { type Scenario, scenarios } from "./preview/scenarios.ts"

initializeTheme()

const root = createRoot(document.getElementById("root")!)
const state = previewState("share", scenarios)

function LiveShare({ fragment }: { fragment: string }) {
  const view = useShareState(fragment)

  return <ShareScreen {...view} />
}

if (state) {
  // Recipients never need the preview, so it loads only when asked for.
  void import("./preview/root.tsx").then(({ start }) => Effect.runFork(start(root, state as Scenario)))
} else if (import.meta.env.DEV && location.hostname === "localhost") {
  root.render(
    <main className="grid min-h-dvh place-items-center">
      <a href="?preview">Preview Share</a>
    </main>
  )
} else {
  // The fragment is the link's secret. Take it out of the address bar before anything renders.
  const fragment = location.hash.slice(1)

  history.replaceState(null, "", "/")
  window.addEventListener("hashchange", () => location.reload())
  root.render(<LiveShare fragment={fragment} />)
}
