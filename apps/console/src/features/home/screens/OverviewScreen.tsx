/**
 * Overview view.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { ArrowUpRight, CaretRightIcon } from "@envoyos/ui/icons"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { lazy, Suspense, useState } from "react"

import { StillConnecting } from "../../../components/LoadFailure.tsx"
import { MetricTrend } from "../../../components/MetricTrend.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { measurementName, measurementValue } from "../../observability/model/measurements.ts"
import { pages } from "../../shell/model/pages.ts"
import { overviewAtom } from "../atoms/overview.ts"
import { WorkspaceSummary } from "../components/WorkspaceSummary.tsx"
import { cardValues, type overviewPanels, panelLabel, type Reading } from "../model/readings.ts"

type PanelName = typeof overviewPanels[number]

const readingCard = "min-w-0 flex flex-col min-h-47 p-3 @min-[720px]:p-4 rounded-lg border border-hairline bg-panel/50"

function ReadingSkeleton({ name }: { name: PanelName }) {
  return (
    <div role="status" className={readingCard}>
      <span className="sr-only">Loading {panelLabel(name)}</span>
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

function ReadingCard({ name, reading }: { name: PanelName; reading: Reading }) {
  const format = useFormat()
  const { view: { since }, href } = useScreen()

  const target = pages.find(([key]) => key === name)?.[0] ?? "metrics"
  const values = "values" in reading && reading.values ? cardValues(name, reading.values) : []
  const available = values.length > 0 && reading.freshness !== "unavailable"

  return (
    <a
      className={readingCard + " motion-safe:transition-colors text-xs text-fg-muted hover:bg-hover wrap-anywhere"}
      href={href(target)}
    >
      <header className="flex items-center justify-between gap-1 text-fg font-medium text-[13px] mb-3">
        <span className="mr-auto">{panelLabel(name)}</span>
        {reading.freshness !== "current" && <StatusValue name={reading.freshness} />}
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
                  title={key.endsWith("_bytes") ? format.number(value) + " bytes" : undefined}
                >
                  {measurementValue(key, value, format)}
                </dd>
              </div>
            ))}
          </dl>
        ) :
        (
          <p className="max-w-sm text-pretty leading-relaxed">
            {reading.freshness === "unavailable"
              ? "Couldn’t load readings. Refresh to try again."
              : "No readings in this time range."}
          </p>
        )}
      <div className="mt-auto flex min-h-13 flex-col">
        <MetricTrend key={since} row={{ name, ...reading }} />
      </div>
    </a>
  )
}

const essential = ["health", "infrastructure"] as const
const diagnostics = ["database", "workflows", "storage", "errors"] as const

function Panel({ name }: { name: PanelName }) {
  const { view } = useScreen()
  const result = useAtomValue(overviewAtom(view.since))

  const readings = AsyncResult.value(result)

  if (Option.isNone(readings)) {
    return result._tag === "Failure"
      ? <ReadingCard name={name} reading={{ freshness: "unavailable" }} />
      : <ReadingSkeleton name={name} />
  }

  return <ReadingCard name={name} reading={readings.value[name] ?? { freshness: "unavailable" }} />
}

// The checklist opens from a click and pulls in setup, recovery and service reads, so it stays off the landing chunk.
const SetupChecklist = lazy(() =>
  import("../components/SetupChecklist.tsx").then(({ SetupChecklist }) => ({ default: SetupChecklist }))
)

/**
 * Read every card in one request. A failing source marks only its own card unavailable.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function OverviewScreen() {
  const [setup, show] = useState(false)
  const { view } = useScreen()

  const overview = overviewAtom(view.since)
  const opening = useAtomValue(overview)._tag === "Initial"
  const refresh = useAtomRefresh(overview)

  return (
    <StillConnecting loading={opening} retry={refresh}>
      <div className="flex justify-end px-3 py-3 @min-[720px]:px-[22px]">
        <Button size="sm" variant="secondary" aria-expanded={setup} onClick={() => show(!setup)}>
          Setup checklist
          <CaretRightIcon className={"motion-safe:transition-transform" + (setup ? " rotate-90" : "")} />
        </Button>
      </div>
      {setup && (
        <Suspense
          fallback={<p role="status" className="px-3 text-xs text-fg-muted @min-[720px]:px-[22px]">Loading…</p>}
        >
          <SetupChecklist />
        </Suspense>
      )}
      <section
        aria-label="System health"
        className="grid gap-3 px-3 pb-3 empty:hidden @min-[560px]:grid-cols-2 @min-[720px]:px-[22px]"
      >
        {essential.map((name) => <Panel key={name} name={name} />)}
      </section>
      <section
        className="grid gap-3 px-3 pb-3 empty:hidden @min-[490px]:grid-cols-2 @min-[920px]:grid-cols-4 @min-[720px]:px-[22px]"
        aria-label="Diagnostic readings"
      >
        {diagnostics.map((name) => <Panel key={name} name={name} />)}
      </section>
      <WorkspaceSummary />
    </StillConnecting>
  )
}
