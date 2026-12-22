/**
 * The Guests page: guest invitations and long-running grants beside the affected member.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { guestsAtom } from "../../features/access/atoms/access.ts"
import { AccessSkeleton } from "../../features/access/components/AccessSkeleton.tsx"
import { GuestsScreen } from "../../features/access/screens/GuestsScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Guest invitations, one server page at a time. `?before=` holds the server cursor of the page.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/guests")({
  staticData: { page: "guests", detailPage: true },
  loaderDeps: ({ search }) => ({ before: String(Reflect.get(search, "before") ?? "") }),
  loader: ({ context, deps }) => preload(context.registry, guestsAtom(deps.before)),
  pendingComponent: AccessSkeleton,
  errorComponent: RouteFailure,
  component: GuestsScreen
})
