/**
 * The Shares page: the owner's review of individual share grants.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { sharesAtom } from "../../features/access/atoms/access.ts"
import { AccessSkeleton } from "../../features/access/components/AccessSkeleton.tsx"
import { SharesScreen } from "../../features/access/screens/SharesScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Share grants, with the open grant beside the list. `?before=` holds the server cursor of the page.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/shares")({
  staticData: { page: "shares", detailPage: true },
  loaderDeps: ({ search }) => ({ before: String(Reflect.get(search, "before") ?? "") }),
  loader: ({ context, deps }) => preload(context.registry, sharesAtom(deps.before)),
  pendingComponent: AccessSkeleton,
  errorComponent: RouteFailure,
  component: SharesScreen
})
