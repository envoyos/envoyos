import { Effect } from "effect"

const key = "tide.returnRoute"

export const rememberRoute = () =>
  Effect.runSync(Effect.option(Effect.try(() => sessionStorage.setItem(key, location.href))))

export const restoreRoute = Effect.option(Effect.try(() => {
  const saved = sessionStorage.getItem(key)
  sessionStorage.removeItem(key)

  if (!saved || location.pathname !== "/" || location.search || location.hash) return

  const route = new URL(saved)
  if (route.origin === location.origin) history.replaceState(null, "", route.href)
}))
