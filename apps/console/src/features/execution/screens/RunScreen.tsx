/**
 * Run details for the selected record.
 * @stability unstable
 * @since 0.0.1
 */
import { buttonVariants } from "@envoyos/ui/button"
import { ArrowUpRight, GitMergeIcon, TerminalIcon, Workflow } from "@envoyos/ui/icons"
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

  const link = buttonVariants({ variant: "secondary", size: "sm" })
  return (
    <Inspector key={screen.view.id} {...screen} row={row} fullPage>
      {(trace) => (
        <>
          <nav aria-label="Related records" className="flex flex-wrap items-center gap-2">
            <a className={link} href={screen.href("workflows", String(row.job))}>
              <Workflow size={14} />View workflow
            </a>
            {typeof row.parent === "string" && (
              <a className={link} href={screen.href("runs", row.parent)}>
                Parent run<ArrowUpRight size={12} />
              </a>
            )}
            {trace && (
              <>
                <a className={link} href={screen.href("logs") + "&trace=" + encodeURIComponent(trace)}>
                  <TerminalIcon size={14} />View logs
                </a>
                <a className={link} href={screen.href("traces", trace)}>
                  <GitMergeIcon size={14} />View trace
                </a>
              </>
            )}
          </nav>
          {row.status === "running" && typeof row.progress === "number" && (
            <div className="mt-4 text-xs text-fg-muted">
              Progress {row.progress}%
              <Progress className="mt-2 w-full" aria-label="Progress" max={100} value={row.progress} />
            </div>
          )}
          {row.journaled === true && typeof row.generation === "number" && (
            <RunJournal generation={row.generation} row={row} />
          )}
        </>
      )}
    </Inspector>
  )
}
