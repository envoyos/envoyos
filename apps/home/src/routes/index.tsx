/**
 * Scope the desktop and its queries to the current grant.
 * @stability unstable
 * @since 0.0.1
 */
import { BrowserTelemetry } from "@envoyos/react-host/BrowserTelemetry"
import { Launch, useLaunch } from "@envoyos/react-host/Launch"
import { useOwner } from "@envoyos/react-host/Owner"
import { Preferences } from "@envoyos/react-host/Preferences"
import { PreviewPanel, previewState } from "@envoyos/react-host/Preview"
import { origins } from "@envoyos/react/Branding"
import { bindTheme } from "@envoyos/ui/theme"
import { createFileRoute } from "@tanstack/react-router"

import { lazy, type ReactNode, Suspense, useCallback, useEffect, useState } from "react"

import { LastWallpaper } from "../features/home/components/Wallpaper.tsx"
import { lastPoster } from "../features/home/model/gallery.ts"
import { Home } from "../features/home/screens/HomeScreen.tsx"
import { homeRuntime } from "../lib/atomRegistry.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/")({ component: HomeRoute })

// Only guest sessions see this screen, so the owner's desktop never downloads it.
const GuestHome = lazy(() =>
  import("../features/home/screens/GuestHome.tsx").then((module) => ({ default: module.GuestHome }))
)

const scenarios = {
  home: "Workspace",
  widgets: "Widgets",
  wallpapers: "Wallpapers",
  orbit: "Orbital Dawn",
  gargantua: "Gargantua",
  kamakura: "Kamakura crossing",
  launcher: "Launcher",
  empty: "No installed apps",
  offline: "Offline",
  loading: "Loading"
}

function Desktop({ scenario, onShown }: { scenario: string | null; onShown?: () => void }) {
  const launch = useLaunch()
  const [runtime] = useState(() => homeRuntime(launch?.session))
  useEffect(() => runtime.revoke, [runtime])
  useEffect(() => onShown?.(), [onShown])

  return (
    <runtime.Boundary>
      <Preferences surface="home" preview={!!scenario} theme={bindTheme}>
        {launch?.session.actor.kind === "guest" ?
          (
            <Suspense fallback={null}>
              <GuestHome />
            </Suspense>
          ) :
          <Home scenario={scenario} />}
      </Preferences>
    </runtime.Boundary>
  )
}

// The desktop waits for the bootstrap read, then preferences. Painting the last wallpaper first replaces the
// launch frame with what the owner saw last. It unmounts once the desktop renders, which paints the same poster
// itself until its scene is ready.
function Backdrop() {
  const [poster] = useState(() => lastPoster(false))

  return poster ?
    (
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none">
        <LastWallpaper poster={poster} />
      </div>
    ) :
    null
}

function HomeEntry({ fallback, onShown }: { fallback?: ReactNode; onShown: () => void }) {
  const owner = useOwner(false, "home")
  const setup = owner && owner.setup !== "complete"

  useEffect(() => {
    if (setup) location.replace("/auth?setup")
    else if (owner === null && !fallback) location.replace("/auth")
  }, [owner, setup, fallback])

  if (owner === undefined || setup) return null
  return fallback ?? (owner ? <Desktop scenario={null} onShown={onShown} /> : null)
}

function HomeRoute() {
  const scenario = previewState("home", scenarios)
  const [shown, setShown] = useState(false)
  const show = useCallback(() => setShown(true), [])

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
              <>
                {!shown && <Backdrop />}
                <Launch
                  surface="home"
                  signedOut={<HomeEntry onShown={show} />}
                  unavailable={(fallback) => <HomeEntry fallback={fallback} onShown={show} />}
                >
                  {(session) => (
                    <>
                      <Desktop scenario={null} onShown={show} />
                      <BrowserTelemetry origin={origins("home").api} csrf={session.csrf} revision={session.revision} />
                    </>
                  )}
                </Launch>
              </>
            )}
          {scenario && <PreviewPanel app="Home" scenarios={scenarios} state={scenario} />}
        </>
      )
  )
}
