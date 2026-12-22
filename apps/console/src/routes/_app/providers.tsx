/**
 * The Providers page: named AI connections.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { profilesAtom } from "../../features/intelligence/atoms/profiles.ts"
import { providersAtom } from "../../features/intelligence/atoms/providers.ts"
import { IntelligenceSkeleton } from "../../features/intelligence/components/IntelligenceSkeleton.tsx"
import { ProvidersScreen } from "../../features/intelligence/screens/ProvidersScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Loads the providers and the model profiles that use them.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/providers")({
  staticData: { page: "providers" },
  loader: ({ context }) => preload(context.registry, providersAtom, profilesAtom),
  pendingComponent: IntelligenceSkeleton,
  errorComponent: RouteFailure,
  component: ProvidersScreen
})
