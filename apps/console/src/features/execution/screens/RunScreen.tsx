/**
 * Run details for the selected record.
 * @stability unstable
 * @since 0.0.1
 */
import { Progress } from "@envoyos/ui/progress"
import { Inspector } from "../../../components/Inspector.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { RunJournal } from "../components/RunJournal.tsx"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RunScreen() {
  const screen = useScreen()
  const row = screen.selected

  if (!row) return null

  return (
    <Inspector key={screen.view.id} {...screen} row={row} fullPage>
      <section className="rounded-lg border border-hairline p-4">
        <div className="flex flex-wrap justify-between gap-2">
          <a className="hover:underline" href={screen.href("workflows", String(row.job))}>View workflow</a>
          {typeof row.parent === "string" && (
            <a className="hover:underline" href={screen.href("runs", row.parent)}>Parent run</a>
          )}
        </div>
        {typeof row.progress === "number" && (
          <label className="block mt-4 text-xs text-fg-muted">
            Progress {row.progress}%
            <Progress className="mt-2 w-full" aria-label="Progress" max={100} value={row.progress} />
          </label>
        )}
      </section>
      {row.journaled === true && typeof row.generation === "number" && (
        <RunJournal generation={row.generation} row={row} />
      )}
    </Inspector>
  )
}
