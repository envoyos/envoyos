/**
 * Scope the desktop and its queries to the current grant.
 * @stability unstable
 * @since 0.0.1
 */
import { Launch, useLaunch } from "@envoyos/react-host/Launch"
import { useOwner } from "@envoyos/react-host/Owner"
import { Preferences } from "@envoyos/react-host/Preferences"
import { PreviewPanel, previewState } from "@envoyos/react-host/Preview"
import { bindTheme } from "@envoyos/ui/theme"
import { createFileRoute } from "@tanstack/react-router"

import { type ReactNode, useEffect, useState } from "react"

import { GuestHome } from "../features/home/screens/GuestHome.tsx"
import { Home } from "../features/home/screens/HomeScreen.tsx"
import { homeRuntime } from "../lib/atomRegistry.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/")({ component: HomeRoute })

const scenarios = {
  home: "Workspace",
  wallpapers: "Wallpapers",
  alpine: "Alpine glow",
  orbit: "Orbital Dawn",
  gargantua: "Gargantua",
  kamakura: "Kamakura crossing",
  launcher: "Launcher",
  activity: "Activity",
  empty: "No installed apps",
  offline: "Offline",
  loading: "Loading"
}

function Desktop({ scenario }: { scenario: string | null }) {
  const launch = useLaunch()
  const [runtime] = useState(() => homeRuntime(launch?.session))
  useEffect(() => runtime.revoke, [runtime])

  return (
    <runtime.Boundary>
      <Preferences surface="home" preview={!!scenario} theme={bindTheme}>
        {launch?.session.actor.kind === "guest" ? <GuestHome /> : <Home scenario={scenario} />}
      </Preferences>
    </runtime.Boundary>
  )
}

function HomeEntry({ fallback }: { fallback?: ReactNode }) {
  const owner = useOwner(false, "home")
  const setup = owner && owner.setup !== "complete"

  useEffect(() => {
    if (setup) location.replace("/auth?setup")
    else if (owner === null && !fallback) location.replace("/auth")
  }, [owner, setup, fallback])

  if (owner === undefined || setup) return null
  return fallback ?? (owner ? <Desktop scenario={null} /> : null)
}

function HomeRoute() {
  const selected = previewState("home", { ...scenarios, kyoto: scenarios.kamakura, horizon: scenarios.gargantua })
  const scenario = selected === "kyoto" ? "kamakura" : selected === "horizon" ? "gargantua" : selected

  return (
    !scenario && import.meta.env.DEV && location.hostname === "localhost" ?
      (
        <main className="grid min-h-dvh place-items-center">
          <a href="?preview">Preview Home</a>
        </main>
      ) :
      (
        <>
          {scenario ?
            <Desktop scenario={scenario} /> :
            (
              <Launch
                surface="home"
                signedOut={<HomeEntry />}
                unavailable={(fallback) => <HomeEntry fallback={fallback} />}
              >
                {() => <Desktop scenario={null} />}
              </Launch>
            )}
          {scenario && <PreviewPanel app="Home" scenarios={scenarios} state={scenario} />}
        </>
      )
  )
}
