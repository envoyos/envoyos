/**
 * The personal launcher intentionally keeps operational detail out of the wallpaper.
 * @stability unstable
 * @since 0.0.1
 */
import { useHotkey } from "@tanstack/react-hotkeys"
import { Moon, Pause, Play, Search, Sun } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { createRoot } from "react-dom/client"

import { usePreference } from "@envoyos/react/Access"
import { Launcher } from "@envoyos/ui/Launcher"
import "@envoyos/ui/system.css"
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

function Home() {
  const dialog = useRef<HTMLDialogElement>(null)
  const [motion, setMotion] = usePreference("motion", "auto")
  const paused = motion === "still"
  const [theme, setTheme] = usePreference("theme", "light")
  const dark = theme === "dark"
  const open = () => dialog.current?.showModal()

  useHotkey("Mod+K", open)

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light"
  }, [dark])

  return (
    <main className={paused ? "dawn still" : "dawn"}>
      <Lake />
      <Clock />
      <nav aria-label="Home">
        <button onClick={open}>
          <Search />Open
        </button>
        <button
          aria-label={paused ? "Resume motion" : "Pause motion"}
          onClick={() => setMotion(paused ? "auto" : "still")}
        >
          {paused ? <Play /> : <Pause />}
        </button>
        <button aria-label={dark ? "Light theme" : "Dark theme"} onClick={() => setTheme(dark ? "light" : "dark")}>
          {dark ? <Sun /> : <Moon />}
        </button>
      </nav>
      <Launcher
        dialog={dialog}
        entries={["ui", "auth", "api"].map((host) => ({
          name: host === "ui" ? "UI kit" : host === "auth" ? "Account" : "API reference",
          href: "https://" + host + "." + location.host + (host === "api" ? "/docs" : "/")
        }))}
      />
    </main>
  )
}

createRoot(document.getElementById("root")!).render(<Home />)
