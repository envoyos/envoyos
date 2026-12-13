/**
 * Personal start page with keyboard access to the installed system hosts.
 * @stability unstable
 * @since 0.0.1
 */
import { usePreference } from "@envoyos/react/Access"
import { useNow } from "@envoyos/react/Browser"
import { useOwner } from "@envoyos/react/Owner"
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

import { ThemeSwitch } from "@envoyos/ui/theme"
import { useHotkey } from "@tanstack/react-hotkeys"
import { lazy, Suspense, useState } from "react"

const Personal = lazy(() => import("../components/Activity.tsx"))

const Lockup = lazy(() => import("@envoyos/ui/logo").then(({ Lockup }) => ({ default: Lockup })))

function Today() {
  const now = useNow(30000)

  return (
    <time dateTime={now.toISOString()}>
      {now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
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
  const owner = useOwner(preview)
  const local = location.hostname === "localhost"
  const account = "/auth"
  const kit = local ? "http://localhost:4000/" : "https://ui." + location.host + "/"
  const consoleUrl = local ? "http://localhost:4004/" : "https://console." + location.host + "/"
  const suffix = preview ? "?preview" : ""
  const [favorite, setFavorite] = usePreference(preview ? "home.demo.v1.favorite" : "home.v1.favorite", "Console")
  const apps = [
    { name: "UI kit", icon: Boxes, href: kit },
    { name: "Console", icon: MonitorIcon, href: consoleUrl + suffix },
    { name: "Account", icon: UserRound, href: account + suffix }
  ]
  const resources = [
    { name: "Icons", icon: LayoutGridIcon, href: kit + "foundations/icons" },
    { name: "Illustrations", icon: LayersIcon, href: kit + "foundations/illustrations" },
    ...local ? [] : [{ name: "API reference", icon: BookOpen, href: "https://api." + location.host + "/docs" }]
  ]
  useHotkey("Mod+K", () => setOpen(true))

  return (
    <main className="mx-auto min-h-dvh max-w-4xl px-5 pb-20 text-[13px] sm:px-12 [&_a]:focus-ring [&_button]:focus-ring">
      <header className="flex h-20 items-center justify-between">
        {owner?.name || owner?.image ?
          (
            <span className="mr-4 flex min-w-0 items-center gap-2.5 text-base font-semibold">
              {owner.image && <img alt="" src={owner.image} className="size-8 rounded-lg" />}
              <span className="truncate">{owner.name ?? "Workspace"}</span>
            </span>
          ) :
          (
            <Suspense fallback={<span className="h-5 w-24" />}>
              <Lockup size="sm" />
            </Suspense>
          )}
        <ThemeSwitch className="w-28" />
      </header>
      <section className="mt-[8vh]">
        <div className="mb-7 flex items-end justify-between gap-2">
          <div className="text-fg-muted">
            <Today />
            <h1 className="mt-1 text-3xl font-[560] tracking-tight text-ink">Home</h1>
          </div>
          <button
            className="flex h-8 items-center gap-2 rounded-md border border-hairline bg-panel px-2.5 text-fg-muted hover:bg-hover"
            aria-label="Open app search"
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
          >
            <Search size={15} />Find an app{" "}
            <kbd className="hidden text-xs sm:inline">{/Mac/.test(navigator.platform) ? "⌘ K" : "Ctrl K"}</kbd>
          </button>
        </div>
        <nav aria-label="Apps" className="grid gap-2 sm:grid-cols-3">
          {apps.toSorted((a, b) => Number(b.name === favorite) - Number(a.name === favorite)).map((
            { name, icon: Icon, href }
          ) => (
            <div
              key={name}
              className="flex items-center rounded-lg border border-hairline bg-linear-to-br from-panel to-bg pr-3 hover:border-icon-muted"
            >
              <a className="flex flex-1 items-center gap-3 rounded-md p-4 font-medium sm:py-6" href={href}>
                <Icon size={18} />
                {name}
              </a>
              <button
                aria-label={"Pin " + name}
                aria-pressed={name === favorite}
                className="rounded p-1 text-icon-muted hover:text-fg aria-pressed:text-accent"
                onClick={() => setFavorite(name === favorite ? "" : name)}
              >
                <StarIcon size={15} />
              </button>
            </div>
          ))}
        </nav>
        <Suspense fallback={<p role="status" className="mt-8 text-fg-muted">Loading activity…</p>}>
          <Personal
            preview={preview}
            consoleUrl={consoleUrl}
            open={open}
            close={() => setOpen(false)}
            entries={[...apps, ...resources]}
          />
        </Suspense>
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
      </section>
    </main>
  )
}
