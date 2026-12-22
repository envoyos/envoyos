/**
 * The Overview page, the Console's landing route at `/`.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { overviewAtom } from "../../features/home/atoms/overview.ts"
import { OverviewScreen } from "../../features/home/screens/OverviewScreen.tsx"
import { preload } from "../../lib/preload.ts"
import { windowOf } from "../../lib/routeView.ts"

/**
 * The overview. Its cards render their own loading state, so the landing route adds no pending module.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/")({
  staticData: { page: "overview" },
  loaderDeps: ({ search }) => ({ since: windowOf(Reflect.get(search, "since")) }),
  loader: ({ context, deps }) => preload(context.registry, overviewAtom(deps.since)),
  errorComponent: RouteFailure,
  component: OverviewScreen
})
