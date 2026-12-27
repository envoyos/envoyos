/**
 * Overview view.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { CaretRightIcon } from "@envoyos/ui/icons"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { lazy, Suspense, useEffect, useState } from "react"

import { StillConnecting } from "../../../components/LoadFailure.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { trendsAtom } from "../atoms/overview.ts"
import { ReadingCard, ReadingSkeleton } from "../components/ReadingCard.tsx"
import { RecentRuns } from "../components/RecentRuns.tsx"
import { WorkspaceSummary } from "../components/WorkspaceSummary.tsx"
import { cards } from "../model/cards.ts"

// The checklist opens from a click and pulls in setup, recovery and service reads, so it stays off the landing chunk.
const SetupChecklist = lazy(() =>
  import("../components/SetupChecklist.tsx").then(({ SetupChecklist }) => ({ default: SetupChecklist }))
)

/**
 * How the server is doing, then what the workspace holds, then what ran last.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function OverviewScreen() {
  const [setup, show] = useState(false)
  const { view } = useScreen()
  const atom = trendsAtom(view.since)
  const result = useAtomValue(atom)
  const refresh = useAtomRefresh(atom)
  const opening = result._tag === "Initial"
  const trends = Option.getOrUndefined(AsyncResult.value(result))

  // The server adds a reading every few seconds. A page left open follows it without a visible refresh.
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") refresh()
    }, 30_000)

    return () => clearInterval(timer)
  }, [refresh])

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
        aria-label="Server"
        aria-busy={opening || undefined}
        className="grid grid-cols-2 gap-3 px-3 pb-3 @min-[720px]:px-[22px] @min-[980px]:grid-cols-3"
      >
        {opening && <span role="status" className="sr-only">Loading readings</span>}
        {cards.map((card) =>
          opening
            ? <ReadingSkeleton key={card.name} label={card.label} />
            : <ReadingCard key={card.name} card={card} trends={trends} />
        )}
      </section>
      <WorkspaceSummary />
      <RecentRuns />
    </StillConnecting>
  )
}
