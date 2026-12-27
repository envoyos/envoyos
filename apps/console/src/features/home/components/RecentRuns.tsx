/**
 * The newest runs on the overview, in the same table the runs page draws.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { AsyncResult } from "effect/reactivity"

import { tableDefaults } from "../../../components/DisplayOptions.tsx"
import { RecordLayouts } from "../../../components/RecordLayouts.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { describe } from "../../../lib/collection.ts"
import { runsAtom } from "../../execution/atoms/runs.ts"
import { runList } from "../../execution/model/listings.ts"

const shown = 6

/**
 * Stays out of the way until something has run.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RecentRuns() {
  const { href } = useScreen()
  const runs = useAtomValue(runsAtom(""))
  const page = AsyncResult.getOrElse(runs, () => undefined)
  const rows = page?.items.slice(0, shown) ?? []

  if (!rows.length) return null

  return (
    <section aria-label="Recent runs" className="grid gap-1 pt-3">
      <header className="flex h-7 items-center justify-between px-3 @min-[720px]:px-[22px]">
        <h2 className="text-[13px] font-medium text-ink">Recent runs</h2>
        <a href={href("runs")} className="text-xs text-fg-muted hover:text-ink">View all</a>
      </header>
      <RecordLayouts
        listing={runList}
        rows={rows}
        columns={describe(rows, [...runList.columns])}
        settings={{ ...tableDefaults, hidden: [...tableDefaults.hidden, "version", "updated"] }}
      />
    </section>
  )
}
