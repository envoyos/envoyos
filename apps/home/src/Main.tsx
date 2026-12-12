/**
 * Home owns its launcher preview.
 * @stability unstable
 * @since 0.0.1
 */
import "@envoyos/ui/system.css"
import { PreviewPanel, previewState } from "@envoyos/ui/preview"
import { initializeTheme } from "@envoyos/ui/theme"
import { createRoot } from "react-dom/client"

import { Home } from "./Home.tsx"

initializeTheme()

const scenarios = { home: "Workspace", launcher: "Launcher" }
const scenario = previewState("home", scenarios)

createRoot(document.getElementById("root")!).render(
  <>
    <Home scenario={scenario} />
    {scenario && <PreviewPanel app="Home" scenarios={scenarios} state={scenario} />}
  </>
)
