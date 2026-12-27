/**
 * The Models page: the smart and fast models, and every other one.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { profilesAtom } from "../../features/intelligence/atoms/profiles.ts"
import { IntelligenceSkeleton } from "../../features/intelligence/components/IntelligenceSkeleton.tsx"
import { ModelsScreen } from "../../features/intelligence/screens/ModelsScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Loads the model profiles.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/models")({
  staticData: { page: "models" },
  loader: ({ context }) => preload(context.registry, profilesAtom),
  pendingComponent: IntelligenceSkeleton,
  errorComponent: RouteFailure,
  component: ModelsScreen
})
