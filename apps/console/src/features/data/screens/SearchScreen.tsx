/**
 * Semantic search state, embedding model builds and the document projection.
 * @stability unstable
 * @since 0.0.1
 */
import { useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { QueryState } from "../../../components/QueryState.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { searchStatusAtom } from "../atoms/search.ts"
import { searchModels, type SearchModelSource } from "../atoms/searchModels.ts"
import { SearchDocumentsSkeleton, SearchModelsSkeleton } from "../components/DataSkeletons.tsx"
import { SearchDocuments } from "../components/SearchDocuments.tsx"
import { SearchModelsLayout } from "../components/SearchModels.tsx"

function Models({ source }: { source: SearchModelSource }) {
  const { operator } = useScreen()
  const registry = operator.runtime.registry
  const { result, refresh } = useQuery({
    atom: source.models,
    registry,
    app: "system",
    resource: "search-models",
    invalidate: () => registry.refresh(source.models)
  })
  // A failed poll keeps the models it last read, so a build in progress stays on screen.
  const models = Option.getOrUndefined(AsyncResult.value(result))
  const failed = result._tag === "Failure" && !result.waiting

  if (result._tag === "Initial") return <SearchModelsSkeleton />
  if (!models) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 text-xs">
        Couldn’t load embedding models.
        <Button size="sm" onClick={refresh}>Try again</Button>
      </div>
    )
  }

  return (
    <>
      {failed && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-xs">
          Couldn’t refresh embedding models. These may be out of date.
          <Button size="sm" variant="secondary" onClick={refresh}>Try again</Button>
        </div>
      )}
      <SearchModelsLayout models={models} source={source} />
    </>
  )
}

/**
 * Embedding models load on their own; the document readings wait for the index status.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SearchScreen() {
  return (
    <div className="grid gap-5 px-3 py-4 @min-[720px]:px-[22px]">
      <Models source={searchModels} />
      <QueryState atom={searchStatusAtom} name="search" pending={<SearchDocumentsSkeleton />}>
        {(status) => <SearchDocuments status={status} />}
      </QueryState>
    </div>
  )
}
