/**
 * Semantic search state, embedding model builds and the document projection.
 * @stability unstable
 * @since 0.0.1
 */
import type { SearchModel } from "@envoyos/api/Workspace"
import { useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { LayersIcon } from "@envoyos/ui/icons"

import { QueryState } from "../../../components/QueryState.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { searchStatusAtom } from "../atoms/search.ts"
import { searchModels, type SearchModelSource } from "../atoms/searchModels.ts"
import { SearchDocumentsSkeleton } from "../components/DataSkeletons.tsx"
import { Reading, ReadingPanel } from "../components/ReadingPanel.tsx"
import { SearchDocuments } from "../components/SearchDocuments.tsx"
import { AddModel, coverage, ModelList } from "../components/SearchModels.tsx"

type Model = typeof SearchModel.Type

// The loading skeleton measures the same layout without reading the models.
const sample: ReadonlyArray<Model> = [{
  key: "provider/model/768",
  state: "active",
  profile: "profile",
  provider: "ollama",
  model: "Embedding model",
  dimension: 768,
  privacy: "confidential",
  created: 1700000000000,
  activated: 1700000000000,
  documents: 1000,
  covered: 1000,
  pending: 0,
  failed: 0,
  failures: []
}]

function Semantic({ models }: { models: ReadonlyArray<Model> }) {
  const format = useFormat()
  const active = models.find((model) => model.state === "active")
  const building = models.find((model) => model.state === "building")
  const shown = building ?? active

  return (
    <ReadingPanel
      heading="Semantic search"
      icon={<LayersIcon size={16} className="text-icon" />}
      {...shown && { rate: shown.documents ? shown.covered / shown.documents : null }}
    >
      <Reading label="State" value={<StatusValue name={active ? "Active" : building ? "Building" : "Off"} />} />
      {active && <Reading label="Active model" value={active.model} />}
      {active && <Reading label="Vector size" value={format.number(active.dimension)} />}
      {building && <Reading label="Building" value={building.model} />}
      {shown && <Reading label="Coverage" value={coverage(shown, format)} />}
      {!shown && (
        <p className="py-2.5 text-xs text-fg-muted">
          Search matches words only. Assign an embedding profile to Search embeddings in AI access, then use it here.
        </p>
      )}
    </ReadingPanel>
  )
}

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
  const models = result._tag === "Success" ? result.value : []

  if (result._tag === "Initial") return <ModelsLayout models={sample} source={source} />
  if (result._tag === "Failure" && !models.length) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 text-xs">
        Couldn’t load embedding models.
        <Button size="sm" onClick={refresh}>Retry</Button>
      </div>
    )
  }

  return <ModelsLayout models={models} source={source} />
}

function ModelsLayout({ models, source }: { models: ReadonlyArray<Model>; source: SearchModelSource }) {
  return (
    <>
      <Semantic models={models} />
      <AddModel source={source} building={models.some((model) => model.state === "building")} />
      <ModelList models={models} source={source} />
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
