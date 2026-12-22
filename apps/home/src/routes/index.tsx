/**
 * Scope the desktop and its queries to the current grant.
 * @stability unstable
 * @since 0.0.1
 */
import { BrowserTelemetry } from "@envoyos/react-host/BrowserTelemetry"
import { Launch, useLaunch } from "@envoyos/react-host/Launch"
import { useOwner } from "@envoyos/react-host/Owner"
import { Preferences } from "@envoyos/react-host/Preferences"
import { previewState } from "@envoyos/react-host/Preview"
import { origins } from "@envoyos/react/Branding"
import { bindTheme } from "@envoyos/ui/theme"
import { createFileRoute } from "@tanstack/react-router"
import { lazy, type ReactNode, Suspense, useCallback, useEffect, useState } from "react"

import { ClockFormat } from "../features/home/components/ClockFormat.tsx"
import { LastWallpaper } from "../features/home/components/Wallpaper.tsx"
import { lastPoster } from "../features/home/model/gallery.ts"
import { Home } from "../features/home/screens/HomeScreen.tsx"
import { homeRuntime } from "../lib/atomRegistry.ts"
import { PreviewMount } from "../preview/mount.tsx"
import { previewApp, type Scenario, scenarios } from "../preview/scenarios.ts"

/**
 * The `/` route: the desktop, the guest home or the preview.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/")({ component: HomeRoute })

// Only guest sessions see this screen, so the owner's desktop never downloads it.
const GuestHome = lazy(() =>
  import("../features/home/screens/GuestHome.tsx").then((module) => ({ default: module.GuestHome }))
)

function Desktop({ onShown }: { onShown: () => void }) {
  const launch = useLaunch()
  const [runtime] = useState(() => homeRuntime(launch?.session))
  useEffect(() => runtime.revoke, [runtime])
  useEffect(() => onShown(), [onShown])

  return (
    <runtime.Boundary>
      <Preferences surface="home" preview={false} theme={bindTheme}>
        <ClockFormat>
          {launch?.session.actor.kind === "guest" ?
            (
              <Suspense fallback={null}>
                <GuestHome launch={launch} />
              </Suspense>
            ) :
            <Home preview={false} />}
        </ClockFormat>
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
  return fallback ?? (owner ? <Desktop onShown={onShown} /> : null)
}

function HomeRoute() {
  // The gate returns one of the names it was given.
  const scenario = previewState(previewApp, scenarios) as Scenario | null
  const [shown, setShown] = useState(false)
  const show = useCallback(() => setShown(true), [])

  // The preview and its made-up world load only behind `?preview`.
  if (scenario) return <PreviewMount scenario={scenario} page="home" />
  if (import.meta.env.DEV && location.hostname === "localhost") {
    return (
      <main className="grid min-h-dvh place-items-center">
        <a href="?preview">Preview Home</a>
      </main>
    )
  }

  return (
    <>
      {!shown && <Backdrop />}
      <Launch
        surface="home"
        signedOut={<HomeEntry onShown={show} />}
        unavailable={(fallback) => <HomeEntry fallback={fallback} onShown={show} />}
      >
        {(session) => (
          <>
            <Desktop onShown={show} />
            <BrowserTelemetry origin={origins("home").api} csrf={session.csrf} revision={session.revision} />
          </>
        )}
      </Launch>
    </>
  )
}
