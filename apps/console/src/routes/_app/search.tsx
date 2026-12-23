/**
 * The Search page: semantic search state, embedding model builds and the document projection.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { searchStatusAtom } from "../../features/data/atoms/search.ts"
import { searchModels } from "../../features/data/atoms/searchModels.ts"
import { DataPending } from "../../features/data/components/DataPending.tsx"
import { SearchScreen } from "../../features/data/screens/SearchScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Loads the search status and the embedding models.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/search")({
  staticData: { page: "search" },
  loader: ({ context }) => preload(context.registry, searchStatusAtom, searchModels.models),
  pendingComponent: DataPending,
  errorComponent: RouteFailure,
  component: SearchScreen
})
