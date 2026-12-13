import { Preferences } from "@envoyos/react/Preferences"
import { runtime } from "./lib/atomRegistry.ts"
/**
 * Home owns its launcher preview.
 * @stability unstable
 * @since 0.0.1
 */
import "@envoyos/ui/system.css"
import { PreviewPanel, previewState } from "@envoyos/ui/preview"
import { bindTheme, initializeTheme } from "@envoyos/ui/theme"
import { createRoot } from "react-dom/client"

import { Home } from "./features/home/screens/HomeScreen.tsx"

initializeTheme("account")

const scenarios = { home: "Workspace", launcher: "Launcher" }
const scenario = previewState("home", scenarios)

createRoot(document.getElementById("root")!).render(
  !scenario && import.meta.env.DEV && location.hostname === "localhost" ?
    (
      <main className="grid min-h-dvh place-items-center">
        <a href="?preview">Preview Home</a>
      </main>
    ) :
    (
      <>
        <runtime.Boundary>
          <Preferences surface="home" preview={!!scenario} theme={bindTheme}>
            <Home scenario={scenario} />
          </Preferences>
        </runtime.Boundary>
        {scenario && <PreviewPanel app="Home" scenarios={scenarios} state={scenario} />}
      </>
    )
)
