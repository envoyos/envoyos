/**
 * Personal start page with keyboard access to the installed system hosts.
 * @stability unstable
 * @since 0.0.1
 */
import { ArrowUpRight, BookOpen, Boxes, FileText, Search, UserRound } from "@envoyos/ui/icons"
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
  const entries = [
    {
      name: "UI kit",
      icon: Boxes,
      href: local ? "http://localhost:4000/" : "https://ui." + location.host + "/",
      hint: "Components and styles"
    },
    { name: "Account", icon: UserRound, href: account + (preview ? "?preview" : ""), hint: "Passkeys and devices" },
    preview ?
      {
        name: "Shared item",
        icon: FileText,
        href: (local ? "http://localhost:4003/" : "https://share." + location.host + "/") + "?preview=file",
        hint: "File preview"
      } :
      {
        name: "API reference",
        icon: BookOpen,
        href: "https://api." + location.host + "/docs",
        hint: "Endpoints and schemas"
      }
  ]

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
        <Today />
        <h1>Workspace</h1>
        <button className="home-search" type="button" aria-label="Open" onClick={() => dialog.current?.showModal()}>
          <Search size={17} /> Find an app <kbd>{/Mac/.test(navigator.platform) ? "⌘ K" : "Ctrl K"}</kbd>
        </button>
        <nav aria-label="Apps">
          {entries.map(({ name, icon: Icon, href, hint }) => (
            <a href={href} key={name}>
              <span>
                <Icon size={19} />
              </span>
              <strong>{name}</strong>
              <small>{hint}</small>
              <ArrowUpRight size={15} />
            </a>
          ))}
        </nav>
      </section>
      <Launcher dialog={dialog} entries={entries} />
    </main>
  )
}
