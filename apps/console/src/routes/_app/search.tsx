import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { searchStatusAtom } from "../../features/data/atoms/search.ts"
import { DataPending } from "../../features/data/components/DataPending.tsx"
import { SearchScreen } from "../../features/data/screens/SearchScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * The Search page reads its own data and owns its loading and failure states.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/search")({
  staticData: { page: "search", detailPage: false, ownsData: true },
  loader: ({ context }) => preload(context.registry, searchStatusAtom),
  pendingComponent: DataPending,
  errorComponent: RouteFailure,
  component: SearchScreen
})
