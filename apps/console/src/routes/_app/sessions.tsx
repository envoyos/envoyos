/**
 * The Sessions page: when the owner verified each session and when its access ends.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { sessionsAtom } from "../../features/access/atoms/access.ts"
import { SessionsSkeleton } from "../../features/access/components/AccessSkeleton.tsx"
import { SessionsScreen } from "../../features/access/screens/SessionsScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Signed-in sessions. `?before=` holds the server cursor of the page.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/sessions")({
  staticData: { page: "sessions", detailPage: true },
  loaderDeps: ({ search }) => ({ before: String(Reflect.get(search, "before") ?? "") }),
  loader: ({ context, deps }) => preload(context.registry, sessionsAtom(deps.before)),
  pendingComponent: SessionsSkeleton,
  errorComponent: RouteFailure,
  component: SessionsScreen
})
