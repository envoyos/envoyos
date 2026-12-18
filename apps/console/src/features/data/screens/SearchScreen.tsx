import { Button } from "@envoyos/ui/button"
import { Schema } from "effect"
import { Breakdown } from "../../../components/Breakdown.tsx"
import { StatGrid } from "../../../components/StatGrid.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/records.ts"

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
  const { documents, covered, activeModel, rebuilds } = Object.fromEntries(
    rows.map((row) => [String(row.name), row.value])
  )
  const items = rows.filter((row) => row.name !== "rebuilds").map((row) =>
    row.name === "indexAgeMs"
      ? {
        ...row,
        name: "Index age",
        value: typeof row.value === "number" ? Math.floor(row.value / 1000).toLocaleString() + " s" : "—"
      }
      : row
  )
  return (
    <>
      <Breakdown
        label="Index coverage"
        groups={[["Ready", Number(covered)], ["Remaining", Number(documents) - Number(covered)]]}
      />
      <StatGrid items={items} />
      {Schema.is(jobs)(rebuilds) && rebuilds.length > 0 && (
        <section className="mx-3 @min-[720px]:mx-[22px] overflow-hidden rounded-lg border border-hairline">
          <h2 className="bg-panel px-4 py-3 font-medium">Index builds</h2>
          {rebuilds.map((job) => (
            <div
              key={job.model}
              className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 border-t border-hairline text-xs text-fg-muted"
            >
              <div className="min-w-32 grow">
                <span className="font-medium text-fg wrap-anywhere">{job.model}</span>
                <p className="mt-1">{display("updatedAt", job.updatedAt)}</p>
              </div>
              <span className="tabular-nums">
                {job.processed.toLocaleString()} processed, {job.failed.toLocaleString()} failed
              </span>
              <StatusValue name={job.phase} />
              {job.model === activeModel
                ? <StatusValue name="Active" />
                : job.phase === "complete" && job.failed === 0 && (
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
        </section>
      )}
    </>
  )
}
