/**
 * Active search coverage and build history.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { DatabaseIcon, LayersIcon, RotateCwIcon } from "@envoyos/ui/icons"
import { Schema } from "effect"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { actions } from "../../../lib/actions.ts"
import { display } from "../../../lib/records.ts"
import { Reading, ReadingPanel } from "../components/ReadingPanel.tsx"

const jobs = Schema.Array(
  Schema.Struct({
    model: Schema.String,
    phase: Schema.String,
    processed: Schema.Int,
    failed: Schema.Int,
    updatedAt: Schema.Int
  })
)

/** @stability unstable */
export function SearchScreen() {
  const { rows, act } = useScreen()
  const active = rows.find((row) => row.name === "activeModel")
  if (!active) return <p role="status" className="p-5 text-fg-muted">No search index configured.</p>

  const stats = new Map(rows.map(({ name, value }) => [String(name), value]))
  const documents = Number(stats.get("documents") ?? 0)
  const covered = Number(stats.get("covered") ?? 0)
  const age = stats.get("indexAgeMs")
  const rebuilds = stats.get("rebuilds")
  const builds = Schema.is(jobs)(rebuilds) ? rebuilds : []

  return (
    <div className="grid gap-5 px-3 py-4 @min-[720px]:px-[22px]">
      <div className="grid gap-4 @min-[850px]:grid-cols-[1.25fr_1fr]">
        <ReadingPanel
          heading="Index coverage"
          icon={<DatabaseIcon size={16} className="text-icon" />}
          rate={documents ? covered / documents : null}
        >
          <Reading label="Documents" value={documents.toLocaleString()} />
          <Reading label="Indexed" value={covered.toLocaleString()} />
          <Reading label="Remaining" value={Math.max(0, documents - covered).toLocaleString()} />
          {stats.has("failed") && <Reading label="Failed" value={Number(stats.get("failed")).toLocaleString()} />}
        </ReadingPanel>
        <ReadingPanel
          heading="Active index"
          icon={<LayersIcon size={16} className="text-icon" />}
          action={actions("search", active).includes("rebuild") && (
            <Button size="sm" variant="secondary" onClick={() => act("rebuild", active)}>
              <RotateCwIcon />Rebuild index
            </Button>
          )}
        >
          <Reading label="Model" value={String(active.value)} />
          {stats.has("dimension") && (
            <Reading label="Dimensions" value={Number(stats.get("dimension")).toLocaleString()} />
          )}
          <Reading label="Generation" value={String(stats.get("generation") ?? "—")} />
          <Reading
            label="Index age"
            value={typeof age === "number" ? Math.floor(age / 1000).toLocaleString() + " s" : "—"}
          />
        </ReadingPanel>
      </div>
      <section className="grid gap-2">
        <h2 className="font-medium">Index builds</h2>
        <div className="divide-y divide-hairline rounded-xl border border-hairline">
          {!builds.length && <p className="p-4 text-xs text-fg-muted">No builds yet.</p>}
          {builds.map((job) => (
            <div
              key={job.model}
              className="grid grid-cols-[1fr_auto] items-center gap-x-5 gap-y-2 p-4 text-xs text-fg-muted @min-[670px]:grid-cols-[2fr_1fr_1fr_1fr_auto]"
            >
              <div className="min-w-0">
                <h3 className="wrap-anywhere text-[13px] font-medium text-fg">{job.model}</h3>
                <p className="mt-1">{display("updatedAt", job.updatedAt)}</p>
              </div>
              <StatusValue name={job.phase === "complete" ? "Completed" : job.phase} />
              <span className="tabular-nums">{job.processed.toLocaleString()} processed</span>
              <span className={job.failed ? "text-danger" : ""}>{job.failed.toLocaleString()} failed</span>
              {job.model === active.value ?
                <StatusValue name="Active" /> :
                job.phase === "complete" && job.failed === 0 &&
                (
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={"Activate " + job.model}
                    onClick={() => act("activateIndex", { name: "Model", value: job.model })}
                  >
                    Activate
                  </Button>
                )}
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
