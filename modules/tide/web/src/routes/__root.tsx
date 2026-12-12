import { HapticsProvider } from "@envoyos/tide-ui/haptics"
import { SkeletonProvider } from "@envoyos/tide-ui/skeleton"
import { Toaster } from "@envoyos/tide-ui/toast"
import { createRootRoute, HeadContent, Outlet } from "@tanstack/react-router"

export const Route = createRootRoute({ component: RootComponent })

function RootComponent() {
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
