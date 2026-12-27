/**
 * Scope the desktop and its queries to the current grant.
 * @stability unstable
 * @since 0.0.1
 */
import { useLaunch } from "@envoyos/react-host/Launch"
import { useOwner } from "@envoyos/react-host/Owner"
import { createFileRoute, Navigate } from "@tanstack/react-router"
import { lazy, Suspense, useCallback, useEffect, useState } from "react"

import { SessionEnded } from "../../features/home/components/SessionEnded.tsx"
import { LastWallpaper } from "../../features/home/components/Wallpaper.tsx"
import { lastPoster } from "../../features/home/model/gallery.ts"
import { Home } from "../../features/home/screens/HomeScreen.tsx"
import { Session } from "../../lib/session.tsx"
import { markSignedIn, wasSignedIn } from "../../lib/sessionMarker.ts"

/**
 * The `/` route: the desktop, the local desktop while signed out, or the guest home.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/")({ component: HomeRoute, staticData: { preview: "home" } })

// Only guest sessions see this screen, so the owner's desktop never downloads it.
const GuestHome = lazy(() =>
  import("../../features/home/screens/GuestHome.tsx").then((module) => ({ default: module.GuestHome }))
)

function Desktop({ onShown }: { onShown: () => void }) {
  const launch = useLaunch()
  useEffect(() => onShown(), [onShown])
  useEffect(() => {
    if (launch) markSignedIn()
  }, [launch])

  // The owner has not finished the setup, so the desktop waits.
  if (launch?.session.setup) return <Navigate to="/setup" replace />

  return launch?.session.actor.kind === "guest" ?
    (
      <Suspense fallback={null}>
        <GuestHome launch={launch} />
      </Suspense>
    ) :
    <Home preview={false} />
}

// The desktop waits for the bootstrap read, then preferences. Painting the last wallpaper first replaces the
// launch frame with what the owner saw last. It unmounts once the desktop renders, which paints the same poster itself
// until its scene is ready.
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

// Signed out, the desktop is local to this browser once the workspace has an owner. A tab whose session ended says so
// over it, so the owner's desktop never just turns into another one.
function SignedOut({ onShown }: { onShown: () => void }) {
  const owner = useOwner(false, "home")
  const setup = owner && owner.setup !== "complete"
  const [ended, dismiss] = useState(wasSignedIn)

  useEffect(() => {
    if (setup) location.replace("/auth?setup")
    else if (owner === null) location.replace("/auth")
  }, [owner, setup])

  if (!owner || setup) return null

  return (
    <>
      <Desktop onShown={onShown} />
      {ended && <SessionEnded onDismiss={() => dismiss(false)} />}
    </>
  )
}

function HomeRoute() {
  const [shown, setShown] = useState(false)
  const show = useCallback(() => setShown(true), [])

  return (
    <>
      {!shown && <Backdrop />}
      <Session signedOut={<SignedOut onShown={show} />}>
        <Desktop onShown={show} />
      </Session>
    </>
  )
}
