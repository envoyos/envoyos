/**
 * The personal launcher intentionally keeps operational detail out of the wallpaper.
 * @stability unstable
 * @since 0.0.1
 */
import { useHotkey } from "@tanstack/react-hotkeys"
import { Moon, Pause, Play, Search, Sun } from "lucide-react"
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
    <main className={paused ? "dawn still" : "dawn"}>
      <Lake />
      <Clock />
      <nav aria-label="Home">
        <Button variant="ghost" shape="pill" onClick={open}>
          <Search />Open
        </Button>
        <Button
          variant="ghost"
          shape="pill"
          aria-label={paused ? "Resume motion" : "Pause motion"}
          onClick={() => setMotion(paused ? "auto" : "still")}
        >
          {paused ? <Play /> : <Pause />}
        </Button>
        <Button
          variant="ghost"
          shape="pill"
          aria-label={dark ? "Light theme" : "Dark theme"}
          onClick={() => setTheme(dark ? "light" : "dark")}
        >
          {dark ? <Sun /> : <Moon />}
        </Button>
      </nav>
      <Launcher
        dialog={dialog}
        entries={preview ?
          [
            { name: "UI kit", href: "/" },
            { name: "Account", href: "/?preview=auth" },
            { name: "Shared item", href: "/?preview=share" }
          ] :
          ["ui", "auth", "api"].map((host) => ({
            name: host === "ui" ? "UI kit" : host === "auth" ? "Account" : "API reference",
            href: "https://" + host + "." + location.host + (host === "api" ? "/docs" : "/")
          }))}
      />
    </main>
  )
}
