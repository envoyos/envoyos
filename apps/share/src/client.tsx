/**
 * Start the share host in preview or live mode.
 * @stability unstable
 * @since 0.0.1
 */
import "./styles.css"
import { platformVersion } from "@envoyos/protocol/Version"
import { BrowserTelemetry } from "@envoyos/react-host/BrowserTelemetry"
import { previewState } from "@envoyos/react-host/Preview"
import { onCaughtError } from "@envoyos/telemetry-browser/CaughtErrors"
import { initializeTheme } from "@envoyos/ui/theme-preference"
import { createRoot } from "react-dom/client"

import { useShareState } from "./features/share/hooks/useShareState.ts"
import { ShareScreen } from "./features/share/screens/ShareScreen.tsx"
import { type Scenario, scenarios } from "./preview/scenarios.ts"

initializeTheme()

const container = document.getElementById("root")!
const state = previewState("share", scenarios)

function LiveShare({ fragment }: { fragment: string }) {
  const view = useShareState(fragment)

  // Recipients have no session, and the edge image has no deployment revision, so report the platform version.
  return (
    <>
      <ShareScreen {...view} />
      <BrowserTelemetry origin={location.origin} prefix="" revision={platformVersion} />
    </>
  )
}

if (state) {
  // Recipients never need the preview, so it loads only when asked for. The build ships it as a bundle of its own,
  // with its own React, so it renders into the page itself.
  void import("./preview/root.tsx").then(({ start }) => start(container, state as Scenario))
} else if (import.meta.env.DEV && location.hostname === "localhost") {
  createRoot(container).render(
    <main className="grid min-h-dvh place-items-center">
      <a href="?preview">Preview Share</a>
    </main>
  )
} else {
  // The fragment is the link's secret. Take it out of the address bar before anything renders.
  const fragment = location.hash.slice(1)

  history.replaceState(null, "", "/")
  window.addEventListener("hashchange", () => location.reload())
  createRoot(container, { onCaughtError }).render(<LiveShare fragment={fragment} />)
}
