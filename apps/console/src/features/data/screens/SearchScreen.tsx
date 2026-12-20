/**
 * Semantic search state, embedding model builds and the document projection.
 * @stability unstable
 * @since 0.0.1
 */
import type { SearchModel } from "@envoyos/api/Workspace"
import { useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { DatabaseIcon, LayersIcon, RotateCwIcon } from "@envoyos/ui/icons"
import { Schema } from "effect"
import { useEffect } from "react"

import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/records.ts"
import { searchModels, type SearchModelSource } from "../atoms/searchModels.ts"
import { Reading, ReadingPanel } from "../components/ReadingPanel.tsx"
import { AddModel, coverage, ModelList } from "../components/SearchModels.tsx"

type Model = typeof SearchModel.Type

const jobs = Schema.Array(
  Schema.Struct({
    phase: Schema.String,
    processed: Schema.Int,
    failed: Schema.Int,
    updatedAt: Schema.Int
  })
)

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
      {active && <Reading label="Vector size" value={active.dimension.toLocaleString()} />}
      {building && <Reading label="Building" value={building.model} />}
      {shown && <Reading label="Coverage" value={coverage(shown)} />}
      {!shown && (
        <p className="py-2.5 text-xs text-fg-muted">
          Search matches words only. Assign an embedding profile to Search embeddings in AI access, then use it here.
        </p>
      )}
    </ReadingPanel>
  )
}

function Models({ source }: { source: SearchModelSource }) {
  const { operator, pending } = useScreen()
  const registry = operator.runtime.registry
  const { result, refresh } = useQuery({
    atom: source.models,
    registry,
    app: "system",
    resource: "search-models",
    invalidate: () => registry.refresh(source.models)
  })
  const models = result._tag === "Success" ? result.value : []
  const building = models.some((model) => model.state === "building" && model.pending > 0)

  // Follow the build until every queued document has a vector or has failed.
  useEffect(() => {
    if (!building || pending) return
    const timer = window.setInterval(() => registry.refresh(source.models), 2000)
    return () => window.clearInterval(timer)
  }, [building, pending, registry, source.models])

  if (pending || result._tag === "Initial") return <ModelsLayout models={sample} source={source} />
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

/** @stability unstable */
export function SearchScreen() {
  const { rows, act, operator } = useScreen()
  const stats = new Map(rows.map(({ name, value }) => [String(name), value]))
  const documents = Number(stats.get("documents") ?? 0)
  const age = stats.get("indexAgeMs")
  const rebuilds = stats.get("rebuilds")
  const builds = Schema.is(jobs)(rebuilds) ? rebuilds : []

  return (
    <div className="grid gap-5 px-3 py-4 @min-[720px]:px-[22px]">
      <Models source={operator.searchPreview ?? searchModels} />
      <ReadingPanel
        heading="Documents"
        icon={<DatabaseIcon size={16} className="text-icon" />}
        action={
          <Button size="sm" variant="secondary" onClick={() => act("rebuild", { name: "Search documents" })}>
            <RotateCwIcon />Rebuild documents
          </Button>
        }
      >
        <Reading label="Documents" value={documents.toLocaleString()} />
        <Reading label="Failed to read" value={Number(stats.get("failed") ?? 0).toLocaleString()} />
        <Reading label="Generation" value={String(stats.get("generation") ?? "—")} />
        <Reading
          label="Index age"
          value={typeof age === "number" ? Math.floor(age / 1000).toLocaleString() + " s" : "—"}
        />
      </ReadingPanel>
      <section className="grid gap-2">
        <h2 className="font-medium">Document rebuilds</h2>
        <div className="divide-y divide-hairline rounded-xl border border-hairline">
          {!builds.length && <p className="p-4 text-xs text-fg-muted">No rebuilds yet.</p>}
          {builds.map((job) => (
            <div
              key={job.updatedAt}
              className="grid grid-cols-[1fr_auto] items-center gap-x-5 gap-y-2 p-4 text-xs text-fg-muted @min-[670px]:grid-cols-[2fr_1fr_1fr_1fr]"
            >
              <p>{display("updatedAt", job.updatedAt)}</p>
              <StatusValue name={job.phase === "complete" ? "Completed" : job.phase} />
              <span className="tabular-nums">{job.processed.toLocaleString()} processed</span>
              <span className={job.failed ? "text-danger" : ""}>{job.failed.toLocaleString()} failed</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
