/**
 * The error component for a route whose loader or component threw.
 * @stability unstable
 * @since 0.0.1
 */
import { type ErrorComponentProps, useRouter } from "@tanstack/react-router"

import { LoadFailure } from "./LoadFailure.tsx"

/**
 * Catch errors outside the atoms, such as a failed chunk load. Typed query failures render through `QueryState`.
 * Retry reruns the route's loaders and remounts the component.
 *
 * ```ts
 * export const Route = createFileRoute("/_app/deployments")({
 *   loader: ({ context }) => preload(context.registry, deploymentsAtom),
 *   errorComponent: RouteFailure,
 *   component: DeploymentsScreen
 * })
 * ```
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RouteFailure({ reset }: ErrorComponentProps) {
  const router = useRouter()

  return (
    <LoadFailure
      subject="this page"
      offline={!navigator.onLine}
      retry={() => {
        reset()
        void router.invalidate()
      }}
    />
  )
}
