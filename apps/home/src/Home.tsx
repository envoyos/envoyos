/**
 * The personal launcher intentionally keeps operational detail out of the wallpaper.
 * @stability unstable
 * @since 0.0.1
 */
import { BookOpen, Boxes, FileText, Moon, Pause, Play, Search, Sun, UserRound } from "@envoyos/ui/icons"
import { useHotkey } from "@tanstack/react-hotkeys"
import { useEffect, useRef, useState } from "react"

import { usePreference } from "@envoyos/react/Access"
import { Button } from "@envoyos/ui/button"
import { Launcher } from "@envoyos/ui/Launcher"
import { useTheme } from "@envoyos/ui/theme"
import "./home.css"
import { Lake } from "./Lake.tsx"

function Clock() {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 10000)

    return () => clearInterval(timer)
  }, [])

  return (
    <>
      <time dateTime={now.toISOString()}>
        {now.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hour12: false })}
      </time>
      <p>{now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p>
    </>
  )
}

/**
 * Preview destinations stay inside the catalog and never open an operator session.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Home({ preview = false, showLauncher = false }: { preview?: boolean; showLauncher?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [motion, setMotion] = usePreference("motion", "auto")
  const paused = motion === "still"
  const { resolved: theme, setPreference: setTheme } = useTheme()
  const dark = theme === "dark"
  const open = () => dialog.current?.showModal()

  useHotkey("Mod+K", open)

  useEffect(() => {
    if (showLauncher) dialog.current?.showModal()
  }, [showLauncher])

  return (
    <main className="station">
      <Lake paused={paused} />
      <header>
        <Clock />
      </header>
      <nav aria-label="Home">
        <Button variant="ghost" aria-label="Open" shape="pill" onClick={open}>
          <Search />Open app <kbd>{/Mac/.test(navigator.platform) ? "⌘ K" : "Ctrl K"}</kbd>
        </Button>
        <Button
          variant="ghost"
          shape="pill"
          size="icon"
          aria-label={paused ? "Resume motion" : "Pause motion"}
          onClick={() => setMotion(paused ? "auto" : "still")}
        >
          {paused ? <Play /> : <Pause />}
        </Button>
        <Button
          variant="ghost"
          shape="pill"
          size="icon"
          aria-label={dark ? "Light theme" : "Dark theme"}
          onClick={() => setTheme(dark ? "light" : "dark")}
        >
          {dark ? <Sun /> : <Moon />}
        </Button>
      </nav>
      <Launcher
        dialog={dialog}
        entries={[
          { name: "UI kit", icon: Boxes, href: preview ? "/" : "https://ui." + location.host + "/" },
          {
            name: "Account",
            icon: UserRound,
            href: preview ? "/?preview=auth" : "https://auth." + location.host + "/"
          },
          preview ?
            { name: "Shared item", icon: FileText, href: "/?preview=share" } :
            { name: "API reference", icon: BookOpen, href: "https://api." + location.host + "/docs" }
        ]}
      />
    </main>
  )
}
