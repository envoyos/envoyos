/**
 * Overview view.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { ArrowUpRight, CaretRightIcon } from "@envoyos/ui/icons"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Cause, Option, Predicate } from "effect"
import { useEffect, useState } from "react"

import { sampleAtom } from "../../../atoms/samples.ts"
import { MetricTrend } from "../../../components/MetricTrend.tsx"
import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { measurementName, measurementValue, missingHostReadings } from "../../../lib/measurements.ts"
import { type Entry, keyOf, title } from "../../../lib/records.ts"
import { pages } from "../../shell/model/pages.ts"
import { SetupChecklist } from "../components/SetupChecklist.tsx"
import { WorkspaceSummary } from "../components/WorkspaceSummary.tsx"

const secondaryReadings: Readonly<Record<string, string>> = {
  workflows: "installed_jobs_running",
  storage: "storage_bytes"
}

const readingCard = "min-w-0 flex flex-col min-h-47 p-3 @min-[720px]:p-4 rounded-lg border border-hairline bg-panel/50"

function ReadingSkeleton({ name }: { name: string }) {
  return (
    <div role="status" className={readingCard}>
      <span className="sr-only">Loading {name}</span>
      <div className="flex h-5 items-center justify-between">
        <SkeletonBox width="36%" height={12} />
        <SkeletonBox width={14} height={14} />
      </div>
      <div className="mt-3 flex items-baseline gap-2">
        <SkeletonBox width="28%" height={21} />
        <SkeletonBox width="23%" height={11} />
      </div>
      <div className="mt-auto pt-3">
        <SkeletonBox width="100%" height={40} />
      </div>
    </div>
  )
}

function Reading({ row }: { row: Entry }) {
  const { view: { since }, href } = useScreen()
  const target = pages.find(([key]) => key === row.id)?.[0] ?? "metrics"
  const secondary = secondaryReadings[String(row.id)]
  const entries = Object.entries(row.values ?? {})
  const values = row.id === "database"
    ? entries.filter(([key]) => key === "database_size_bytes")
    : secondary
    ? entries.filter(([key], index) => index === 0 || key === secondary)
    : entries.slice(0, 3)
  const label = row.name === "infrastructure" ? "Resources" : row.name === "health" ? "System health" : title(row)
  const available = values.length > 0 && row.freshness !== "unavailable"

  return (
    <a
      className={readingCard + " motion-safe:transition-colors text-xs text-fg-muted hover:bg-hover wrap-anywhere"}
      href={href(target)}
    >
      <header className="flex items-center justify-between gap-1 text-fg font-medium text-[13px] mb-3">
        <span className="mr-auto first-letter:uppercase">{label}</span>
        {row.freshness !== "current" && <Status row={row} />}
        <ArrowUpRight size={14} />
      </header>
      {available ?
        (
          <dl className="grid gap-1">
            {values.map(([key, value], index) => (
              <div
                key={key}
                className={index === 0
                  ? "flex flex-wrap items-baseline gap-x-2 mb-1"
                  : "flex justify-between gap-2"}
              >
                <dt>{measurementName(key)}</dt>
                <dd
                  className={index === 0
                    ? "order-first text-[21px] tracking-tight font-[520] tabular-nums text-ink"
                    : "tabular-nums text-fg"}
                  title={key.endsWith("_bytes") && typeof value === "number"
                    ? value.toLocaleString() + " bytes"
                    : undefined}
                >
                  {measurementValue(key, value)}
                </dd>
              </div>
            ))}
          </dl>
        ) :
        (
          <p className="max-w-sm text-pretty leading-relaxed">
            {row.id === "infrastructure" && row.scope === "prometheus"
              ? missingHostReadings()
              : row.freshness === "unavailable"
              ? "Couldn’t load readings. Refresh to try again."
              : "No readings in this time range."}
          </p>
        )}
      <div className="mt-auto flex min-h-13 flex-col">
        <MetricTrend key={since} row={row} />
      </div>
    </a>
  )
}

const essential = ["health", "infrastructure"] as const
const diagnosticsPanels = ["database", "workflows", "storage", "errors"] as const

function Panel({ name }: { name: typeof essential[number] | typeof diagnosticsPanels[number] }) {
  const { view, operator } = useScreen()
  const result = useAtomValue(sampleAtom(name, view.since))

  useEffect(() => {
    if (
      result._tag === "Failure" &&
      Predicate.isTagged(Option.getOrUndefined(Cause.findErrorOption(result.cause)), "Unauthorized")
    ) operator.runtime.revoke()
  }, [result, operator])

  if (result._tag === "Initial") return <ReadingSkeleton name={name} />
  const row = result._tag === "Success"
    ? { id: name, name, ...result.value }
    : { id: name, name, freshness: "unavailable" }
  return <Reading row={row} />
}

/**
 * Load each reading independently so a slow source only holds up its own card.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function OverviewScreen() {
  const screen = useScreen()
  const [expanded, show] = useState<boolean>()
  const setup = expanded ?? (screen.operator.preview && !screen.pending && !screen.rows.length)

  return (
    <>
      <div className="flex justify-end px-3 py-3 @min-[720px]:px-[22px]">
        <Button size="sm" variant="secondary" aria-expanded={setup} onClick={() => show(!setup)}>
          Setup checklist
          <CaretRightIcon className={"motion-safe:transition-transform" + (setup ? " rotate-90" : "")} />
        </Button>
      </div>
      {setup && <SetupChecklist />}
      <section
        aria-label="System health"
        className="grid gap-3 px-3 pb-3 empty:hidden @min-[560px]:grid-cols-2 @min-[720px]:px-[22px]"
      >
        {screen.pending ? essential.map((name) => <ReadingSkeleton key={name} name={name} />) : screen.operator.preview
          ? screen.rows.filter((row) => row.id === "health" || row.id === "infrastructure")
            .map((row) => <Reading key={keyOf(row)} row={row} />)
          : essential.map((name) => <Panel key={name} name={name} />)}
      </section>
      <section
        className="grid gap-3 px-3 pb-3 empty:hidden @min-[490px]:grid-cols-2 @min-[920px]:grid-cols-4 @min-[720px]:px-[22px]"
        aria-label="Diagnostic readings"
      >
        {screen.pending ?
          diagnosticsPanels.map((name) => <ReadingSkeleton key={name} name={name} />) :
          screen.operator.preview
          ? screen.rows.filter((row) => row.id !== "health" && row.id !== "infrastructure")
            .map((row) => <Reading key={keyOf(row)} row={row} />)
          : diagnosticsPanels.map((name) => <Panel key={name} name={name} />)}
      </section>
      <WorkspaceSummary />
    </>
  )
}
