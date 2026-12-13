import { HapticsProvider } from "@envoyos/tide-ui/haptics"
import { SkeletonProvider } from "@envoyos/tide-ui/skeleton"
import { Toaster } from "@envoyos/tide-ui/toast"
import { createRootRoute, HeadContent, Outlet, useRouterState } from "@tanstack/react-router"

import { useEffect } from "react"
import { describeRoute } from "../lib/documentHead.ts"

export const Route = createRootRoute({ component: RootComponent })

function RootComponent() {
  const path = useRouterState({ select: (state) => state.location.pathname })
  useEffect(() => describeRoute(path), [path])

  return (
    <HapticsProvider>
      <HeadContent />
      <SkeletonProvider>
        <Outlet />
      </SkeletonProvider>
      <Toaster />
    </HapticsProvider>
  )
}
