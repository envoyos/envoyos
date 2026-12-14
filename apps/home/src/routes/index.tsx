import { Preferences } from "@envoyos/react-host/Preferences"
import { PreviewPanel, previewState } from "@envoyos/react-host/Preview"
import { bindTheme } from "@envoyos/ui/theme"
import { createFileRoute } from "@tanstack/react-router"

import { Home } from "../features/home/screens/HomeScreen.tsx"
import { runtime } from "../lib/atomRegistry.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/")({ component: HomeRoute })

const scenarios = {
  home: "Workspace",
  launcher: "Launcher",
  activity: "Activity",
  empty: "No installed apps",
  offline: "Offline",
  loading: "Loading"
}
function HomeRoute() {
  const scenario = previewState("home", scenarios)

  return (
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
}
