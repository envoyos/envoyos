/**
 * Guest applications and display preferences.
 * @stability unstable
 * @since 0.0.1
 */
import { AppMark } from "@envoyos/react-host/AppLabel"
import type { useLaunch } from "@envoyos/react-host/Launch"
import { usePreference } from "@envoyos/react/Access"
import { useAtomSet } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { ThemeSwitch } from "@envoyos/ui/theme"
import { Exit } from "effect"
import { useEffect, useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { renewOnReturn } from "../../../lib/homeGrant.ts"
import { logoutAtom } from "../../account/atoms/identity.ts"
import { Wallpaper } from "../components/Wallpaper.tsx"
import { usePersonalization } from "../hooks/usePersonalization.ts"

/**
 * The guest's desktop for a verified launch. Guest sessions never mount the owner's dashboard or subscribe to its
 * activity.
 * @internal
 */
export function GuestHome({ launch }: { readonly launch: NonNullable<ReturnType<typeof useLaunch>> }) {
  const { session, refresh, refreshing, offline } = launch
  const [layout, chooseLayout] = usePreference("home.guest.layout", "Cards")
  const [favorite, pin] = usePreference("home.guest.pin", "")
  const [failed, fail] = useState(false)
  const personal = usePersonalization(false)
  const logout = useAtomSet(logoutAtom, { mode: "promiseExit" })
  const format = useFormat()
  const [now, setNow] = useState(Date.now)
  const [connected, setConnected] = useState(navigator.onLine)
  const apps = (session.guestApps ?? []).filter((app) => app.expires === null || app.expires > now)
    .sort((a, b) => Number(b.id === favorite) - Number(a.id === favorite))

  useEffect(() => {
    const hide = () => setConnected(false)
    const check = () => {
      setNow(Date.now())
      if (!document.hidden && navigator.onLine) refresh()
    }
    const timer = window.setInterval(check, 15000)
    document.addEventListener("visibilitychange", check)
    window.addEventListener("offline", hide)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", check)
      window.removeEventListener("offline", hide)
    }
  }, [refresh])

  useEffect(() => {
    if (!offline && !refreshing && navigator.onLine) setConnected(true)
  }, [offline, refreshing, session])

  function signOut() {
    void logout().then((exit) => {
      if (Exit.isFailure(exit)) return fail(true)

      renewOnReturn(false)
      location.replace("/auth")
    })
  }

  return (
    <main className="relative isolate flex min-h-dvh items-start justify-center overflow-clip px-4 py-[10vh] text-fg">
      <Wallpaper prefs={personal} />
      <section className="w-full max-w-2xl rounded-2xl bg-panel p-5 text-[13px] shadow-menu">
        <header className="mb-4 flex flex-wrap items-center gap-2">
          <h1 className="me-auto text-lg font-semibold tracking-tight text-ink">Shared with you</h1>
          <Button variant="ghost" onClick={refresh} disabled={refreshing}>Refresh</Button>
          <Button variant="secondary" onClick={signOut}>Sign out</Button>
        </header>
        {failed && (
          <p role="alert" className="mb-3 text-danger-fg">Couldn’t sign out. Check the connection and try again.</p>
        )}
        {offline || !connected ?
          <p role="status" className="text-fg-muted">Reconnect to check your access.</p>
          : apps.length === 0 ?
          (
            <p role="status" className="text-fg-muted">
              Nothing is shared with you right now. Ask the owner to confirm your access.
            </p>
          )
          : (
            <ul className={"grid gap-3 " + (layout === "Cards" ? "sm:grid-cols-2" : "")}>
              {apps.map((app) => (
                <li className="flex items-center gap-2 rounded-xl bg-field pe-3 shadow-hairline" key={app.id}>
                  <a className="focus-ring flex min-w-0 flex-1 items-center gap-3 rounded-xl p-3" href={app.href}>
                    <AppMark app={app.id} large />
                    <span className="grid min-w-0">
                      <span className="truncate font-medium text-ink">{app.name}</span>
                      {app.tester && <span className="text-xs text-fg-muted">Test workspace</span>}
                      <span className="text-xs text-fg-muted">
                        {app.expires === null ? "No end date" : "Until " + format.dateTime(app.expires)}
                      </span>
                    </span>
                  </a>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-pressed={favorite === app.id}
                    aria-label={"Pin " + app.name}
                    onClick={() => pin(favorite === app.id ? "" : app.id)}
                  >
                    {favorite === app.id ? "Pinned" : "Pin"}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        <footer className="mt-5 flex flex-wrap items-center gap-4 border-t border-hairline pt-4">
          <ThemeSwitch className="me-auto w-32" />
          <div className="flex items-center gap-2">
            Wallpaper
            <Choice
              label="Wallpaper"
              value={personal.active}
              onValueChange={personal.choose}
              options={personal.bundled.filter((item) => item.id !== "photo" && (!item.layers.length || item.files))
                .map((
                  { id, name }
                ) => ({ value: id, label: name }))}
            />
          </div>
          <div className="flex items-center gap-2">
            Layout
            <Choice
              label="Layout"
              value={layout}
              onValueChange={chooseLayout}
              options={[{ value: "Cards", label: "Cards" }, { value: "List", label: "List" }]}
            />
          </div>
        </footer>
      </section>
    </main>
  )
}
