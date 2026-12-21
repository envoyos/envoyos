/**
 * The signed-in Console: preferences, skeletons and the router. The entry loads it after the session bootstrap, so
 * the API client and every route stay out of the first download.
 * @stability unstable
 * @since 0.0.1
 */
import { Preferences } from "@envoyos/react-host/Preferences"
import { SkeletonProvider } from "@envoyos/ui/skeleton"
import { bindTheme } from "@envoyos/ui/theme"
import { RouterProvider, useRouterState } from "@tanstack/react-router"
import { type ReactNode, useEffect, useState } from "react"

import type { bind } from "./lib/atomRegistry.ts"
import { getRouter } from "./router.tsx"

// The entry loads the registry through this module. Two separate imports from the entry split the modules they
// share into about ten more chunks.
export { connect } from "./lib/atomRegistry.ts"

/**
 * Load the local rehearsal. It shares the registry and screens with this chunk.
 * @stability unstable
 * @category loaders
 * @since 0.0.1
 */
export const loadPreview = () => import("./preview/install.ts")

/**
 * Mount one operator registry and its router. `create` runs once.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Console({ create, scenario, origin, denied, controls }: {
  create: () => ReturnType<typeof bind>
  scenario: string | null
  origin: string
  denied: ReactNode
  controls: ReactNode
}) {
  const [operator] = useState(create)
  const [router] = useState(() => getRouter({ operator, scenario, origin, registry: operator.runtime.registry }))
  const review = useRouterState({
    router,
    select: ({ location }) => location.pathname === "/mcp" && new URLSearchParams(location.searchStr).has("authorize")
  })
  const { Boundary, revoke } = operator.runtime
  useEffect(() => revoke, [revoke])

  return (
    <>
      <Boundary denied={denied}>
        <Preferences theme={bindTheme} surface="console" preview={!!scenario}>
          <SkeletonProvider>
            <RouterProvider router={router} />
          </SkeletonProvider>
        </Preferences>
      </Boundary>
      {!review && controls}
    </>
  )
}
