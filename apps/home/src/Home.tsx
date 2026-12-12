/**
 * Personal start page with keyboard access to the installed system hosts.
 * @stability unstable
 * @since 0.0.1
 */
import {
  ArrowUpRight,
  BookOpen,
  Boxes,
  Fingerprint,
  LayersIcon,
  LayoutGridIcon,
  Search,
  UserRound
} from "@envoyos/ui/icons"
import { Launcher } from "@envoyos/ui/Launcher"
import { ThemeSwitch } from "@envoyos/ui/theme"
import { useHotkey } from "@tanstack/react-hotkeys"
import { lazy, Suspense, useEffect, useRef, useState } from "react"

import "./home.css"

const Lockup = lazy(() => import("@envoyos/ui/logo").then(({ Lockup }) => ({ default: Lockup })))

function Today() {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000)

    return () => clearInterval(timer)
  }, [])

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
  const dialog = useRef<HTMLDialogElement>(null)
  const preview = scenario !== null
  const local = location.hostname === "localhost"
  const account = local ? "http://localhost:4002/" : "https://auth." + location.host + "/"
  const kit = local ? "http://localhost:4000/" : "https://ui." + location.host + "/"
  const apps = [
    { name: "UI kit", art: "kit", icon: Boxes, href: kit, hint: "Components and styles" },
    {
      name: "Account",
      art: "identity",
      icon: UserRound,
      href: account + (preview ? "?preview" : ""),
      hint: "Passkeys and devices"
    }
  ]
  const resources = [
    { name: "Icons", icon: LayoutGridIcon, href: kit + "foundations/icons" },
    { name: "Illustrations", icon: LayersIcon, href: kit + "foundations/illustrations" }
  ]

  if (!local) {
    resources.push({ name: "API reference", icon: BookOpen, href: "https://api." + location.host + "/docs" })
  }

  useHotkey("Mod+K", () => dialog.current?.showModal())

  useEffect(() => {
    if (scenario === "launcher") dialog.current?.showModal()
  }, [scenario])

  return (
    <main className="workspace-home">
      <header>
        <Suspense fallback={<span className="h-5 w-24" />}>
          <Lockup size="sm" />
        </Suspense>
        <ThemeSwitch className="w-28" />
      </header>
      <section>
        <div className="home-heading">
          <div>
            <Today />
            <h1>Home</h1>
          </div>
          <button
            className="home-search"
            type="button"
            aria-label="Open app search"
            aria-haspopup="dialog"
            onClick={() => dialog.current?.showModal()}
          >
            <Search size={15} /> Find an app <kbd>{/Mac/.test(navigator.platform) ? "⌘ K" : "Ctrl K"}</kbd>
          </button>
        </div>
        <nav className="home-apps" aria-label="Apps">
          {apps.map(({ name, icon: Icon, href, hint, art }) => (
            <a href={href} key={name}>
              <div className="home-art" data-art={art} aria-hidden="true">
                {art === "kit" ?
                  (
                    <svg
                      width="148"
                      height="96"
                      viewBox="0 0 148 96"
                      fill="var(--color-panel)"
                      stroke="currentColor"
                      strokeWidth="1.25"
                    >
                      <g transform="rotate(-9 67 47)">
                        <rect x="20" y="15" width="88" height="60" rx="7" />
                        <path d="M20 29h88M27 22h3m3 0h3m3 0h3M29 40h25M29 48h15M29 56h18" />
                      </g>
                      <g transform="rotate(7 99 58)">
                        <rect x="63" y="30" width="64" height="51" rx="6" />
                        <rect
                          x="71"
                          y="38"
                          width="23"
                          height="12"
                          rx="6"
                          fill="var(--color-accent-solid)"
                          stroke="none"
                        />
                        <circle cx="88" cy="44" r="4" fill="white" stroke="none" />
                        <path d="M101 44h16M71 57h48M71 65h24M71 71h16" />
                        <path
                          d="M108 58l18 9-8 2 5 8-4 2-5-8-5 6z"
                          fill="var(--color-fg)"
                          stroke="var(--color-panel)"
                        />
                      </g>
                    </svg>
                  ) :
                  <Fingerprint size={68} />}
              </div>
              <div className="home-caption">
                <Icon size={18} />
                <span>
                  <strong>{name}</strong>
                  <small>{hint}</small>
                </span>
                <ArrowUpRight size={15} />
              </div>
            </a>
          ))}
        </nav>
        <h2>Resources</h2>
        <nav aria-label="Resources" className="home-resources">
          {resources.map(({ name, icon: Icon, href }) => (
            <a href={href} key={name}>
              <Icon size={16} />
              {name}
              <ArrowUpRight size={14} />
            </a>
          ))}
        </nav>
      </section>
      <Launcher dialog={dialog} entries={[...apps, ...resources]} />
    </main>
  )
}
