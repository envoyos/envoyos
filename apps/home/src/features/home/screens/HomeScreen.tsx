/**
 * Personal start page with keyboard access to the installed system hosts.
 * @stability unstable
 * @since 0.0.1
 */
import { AppIdentities, AppMark } from "@envoyos/react-host/AppLabel"
import { IdentityMark } from "@envoyos/react-host/IdentityMark"
import { useOwner } from "@envoyos/react-host/Owner"
import { usePreference } from "@envoyos/react/Access"
import { installation, origins } from "@envoyos/react/Branding"
import { useNow } from "@envoyos/react/Browser"
import { useAtomValue } from "@envoyos/react/Runtime"
import {
  ArrowUpRight,
  BookOpen,
  Boxes,
  LayersIcon,
  LayoutGridIcon,
  MonitorIcon,
  Search,
  StarIcon,
  UserRound
} from "@envoyos/ui/icons"
import { homeAtom } from "../../../atoms/home.ts"
import { example } from "../../../preview/home.ts"

import { ThemeSwitch } from "@envoyos/ui/theme"
import { useHotkey } from "@tanstack/react-hotkeys"
import { lazy, Suspense, useState } from "react"

const Personal = lazy(() => import("../components/Activity.tsx"))

const hosts = origins("home")

function Today() {
  const now = useNow(30000)

  return (
    <time dateTime={now.toISOString()}>
      {now.toLocaleDateString(installation?.locale, {
        timeZone: installation?.timeZone,
        weekday: "long",
        month: "long",
        day: "numeric"
      })}
    </time>
  )
}

/**
 * The preview routes to local examples without requesting an operator session.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function Home({ scenario }: { readonly scenario: string | null }) {
  const [open, setOpen] = useState(scenario === "launcher")
  const preview = scenario !== null
  const owner = useOwner(preview, "home")
  const local = location.hostname === "localhost"
  const home = installation?.apps.home
  const kit = local ? "http://localhost:4000/" : "https://ui." + location.host + "/"
  const developer = installation?.developerTools ?? (local || location.hostname.endsWith(".localhost"))
  const consoleUrl = local ? "http://localhost:4004/" : hosts.console + "/"
  const suffix = preview ? "?preview" : ""
  const [favorite, setFavorite] = usePreference(
    preview ? "home.demo.v1.favorite" : "home.v1.favorite",
    installation?.defaultApp ?? "console"
  )

  const query = scenario ? example(scenario) : homeAtom
  const dashboard = useAtomValue(query)
  const identities = new Map(dashboard._tag === "Success" ? dashboard.value.apps.map((app) => [app.id, app]) : [])
  const products = new Map(
    Object.values(installation?.apps ?? {}).map(({ id, name, origin }) => [id, { id, name, origin }])
  )
  if (dashboard._tag === "Success") {
    for (const app of dashboard.value.apps) {
      products.set(app.id, {
        id: app.id,
        name: app.name,
        origin: app.origin ?? products.get(app.id)?.origin ?? "https://" + app.host
      })
    }
  }
  for (const id of ["home", "auth", "console", "share", "ui"]) products.delete(id)
  const apps = [
    ...developer ? [{ id: "ui", name: "UI kit", icon: Boxes, href: kit }] : [],
    ...[...products.values()].map(({ id, name, origin }) => ({ id, name, href: origin, icon: undefined })),
    {
      id: "console",
      name: installation?.apps.console?.name ?? "Console",
      icon: MonitorIcon,
      href: consoleUrl + suffix
    },
    {
      id: "auth",
      name: installation?.apps.auth?.name ?? "Account",
      icon: UserRound,
      href: (local ? "/auth" : hosts.account) + suffix
    }
  ]
  const customMark = (id: string) => installation?.apps[id]?.icon || installation?.apps[id]?.logo
  const resources = [
    ...developer ?
      [
        { name: "Icons", icon: LayoutGridIcon, href: kit + "foundations/icons" },
        { name: "Illustrations", icon: LayersIcon, href: kit + "foundations/illustrations" }
      ] :
      [],
    ...installation?.docs ? [{ name: "Documentation", icon: BookOpen, href: installation.docs }] : [],
    ...installation?.support ? [{ name: "Support", icon: UserRound, href: installation.support }] : []
  ]

  useHotkey("Mod+K", () => setOpen(true))

  return (
    <main className="mx-auto min-h-dvh max-w-4xl px-5 pb-20 text-[13px] sm:px-12 [&_a]:focus-ring [&_button]:focus-ring">
      <header className="flex h-20 items-center justify-between">
        <span className="mr-4 flex min-w-0 items-center gap-2.5 text-base font-semibold">
          <IdentityMark app="home" size={28} fallback={owner?.image} />
          <span className="truncate">{installation?.customName ? installation.name : owner?.name ?? "Workspace"}</span>
        </span>
        <ThemeSwitch className="w-28" />
      </header>
      <section className="mt-[8vh]">
        <div className="mb-7 flex items-end justify-between gap-2">
          <div className="min-w-0 wrap-anywhere text-fg-muted">
            <Today />
            <h1 className="mt-1 text-3xl font-[560] tracking-tight text-ink">{home?.title ?? home?.name ?? "Home"}</h1>
            {home?.description && <p className="mt-2 max-w-prose text-sm">{home.description}</p>}
          </div>
          <button
            className="flex h-8 shrink-0 items-center gap-2 rounded-md border border-hairline bg-panel px-2.5 text-fg-muted hover:bg-hover"
            aria-label="Open app search"
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
          >
            <Search size={15} />Find an app{" "}
            <kbd className="hidden text-xs sm:inline">{/Mac/.test(navigator.platform) ? "⌘ K" : "Ctrl K"}</kbd>
          </button>
        </div>
        <AppIdentities value={identities}>
          <nav aria-label="Apps" className="grid gap-2 sm:grid-cols-3">
            {apps.toSorted((a, b) => Number(b.id === favorite) - Number(a.id === favorite)).map((
              { id, name, icon: Icon, href }
            ) => (
              <div
                key={id}
                className="flex items-center rounded-lg border border-hairline bg-linear-to-br from-panel to-bg pr-3 hover:border-icon-muted"
              >
                <a className="flex min-w-0 flex-1 items-center gap-3 rounded-md p-4 font-medium sm:py-6" href={href}>
                  {Icon && !customMark(id) ? <Icon size={18} /> : <AppMark app={id} />}
                  <span className="truncate">{name}</span>
                </a>
                <button
                  aria-label={"Pin " + name}
                  aria-pressed={id === favorite}
                  className="rounded p-1 text-icon-muted hover:text-fg aria-pressed:text-accent"
                  onClick={() => setFavorite(id === favorite ? "" : id)}
                >
                  <StarIcon size={15} />
                </button>
              </div>
            ))}
          </nav>
          <Suspense fallback={<p role="status" className="mt-8 text-fg-muted">Loading activity…</p>}>
            <Personal
              query={query}
              preview={preview}
              consoleUrl={consoleUrl}
              open={open}
              close={() => setOpen(false)}
              entries={[
                ...apps.map(({ id, name, href, icon }) => ({
                  name,
                  href,
                  icon,
                  app: icon && !customMark(id) ? undefined : id
                })),
                ...resources
              ]}
            />
          </Suspense>
        </AppIdentities>
        {resources.length > 0 && (
          <nav
            aria-label="Resources"
            className="mt-9 flex flex-wrap gap-5 border-t border-hairline pt-5 text-xs text-fg-muted"
          >
            {resources.map(({ name, icon: Icon, href }) => (
              <a className="flex items-center gap-1.5 hover:text-ink" href={href} key={name}>
                <Icon size={15} />
                {name}
                <ArrowUpRight size={12} />
              </a>
            ))}
          </nav>
        )}
      </section>
    </main>
  )
}
