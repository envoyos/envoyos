import { GlassThemeProvider } from "@envoyos/glass-ui"
import { createRootRoute, Outlet } from "@tanstack/react-router"
import { useSyncExternalStore } from "react"
import { useTheme } from "../lib/theme.ts"

const dark = window.matchMedia("(prefers-color-scheme: dark)")

function subscribe(change: () => void) {
  dark.addEventListener("change", change)
  return () => dark.removeEventListener("change", change)
}

function Root() {
  const { preference } = useTheme()
  const system = useSyncExternalStore(subscribe, () => dark.matches ? "dark" : "light")
  return (
    <GlassThemeProvider theme={preference === "system" ? system : preference}>
      <Outlet />
    </GlassThemeProvider>
  )
}

export const Route = createRootRoute({ component: Root })
