/**
 * What search covers, and the model that finds things by meaning.
 * @stability unstable
 * @since 0.0.1
 */
import { useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { SparklesIcon } from "@envoyos/ui/icons"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { PageColumn } from "../../../components/PageHeader.tsx"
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
      <SettingsList aria-label="Smart search">
        <SettingsRow role="alert" icon={<SparklesIcon />} title="Couldn’t load smart search">
          <Button variant="secondary" onClick={refresh}>Try again</Button>
        </SettingsRow>
      </SettingsList>
    )
  }

  return (
    <>
      {failed && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 px-1 text-xs text-warning-fg">
          Couldn’t refresh smart search. This may be out of date.
          <Button variant="secondary" onClick={refresh}>Try again</Button>
        </div>
      )}
      <SearchModelsLayout models={models} source={source} />
    </>
  )
}

/**
 * The documents wait for the index status. Smart search loads on its own.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SearchScreen() {
  return (
    <PageColumn kind="list" className="grid max-w-[860px] gap-6 pb-16">
      <QueryState atom={searchStatusAtom} name="search" pending={<SearchDocumentsSkeleton />}>
        {(status) => <SearchDocuments status={status} />}
      </QueryState>
      <Models source={searchModels} />
    </PageColumn>
  )
}
