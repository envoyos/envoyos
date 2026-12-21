import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { budgetsAtom } from "../../features/intelligence/atoms/budgets.ts"
import { profilesAtom } from "../../features/intelligence/atoms/profiles.ts"
import { rolesAtom } from "../../features/intelligence/atoms/roles.ts"
import { RoleAccessSkeleton } from "../../features/intelligence/components/RoleAccessSkeleton.tsx"
import { RoleAccessScreen } from "../../features/intelligence/screens/RoleAccessScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/ai-access")({
  staticData: { page: "ai-access", ownsData: true },
  loader: ({ context }) => preload(context.registry, profilesAtom, rolesAtom, budgetsAtom),
  pendingComponent: RoleAccessSkeleton,
  errorComponent: RouteFailure,
  component: RoleAccessScreen
})
