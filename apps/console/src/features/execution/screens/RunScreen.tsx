/**
 * One run, read by its ID so a run outside the newest page still opens.
 * @stability unstable
 * @since 0.0.1
 */
import { buttonVariants } from "@envoyos/ui/button"
import { ArrowUpRight, GitMergeIcon, TerminalIcon, Workflow } from "@envoyos/ui/icons"
import { Progress } from "@envoyos/ui/progress"
import { useParams } from "@tanstack/react-router"

import { Inspector } from "../../../components/Inspector.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { runAtom, runHistoryAtom } from "../atoms/runs.ts"
import { ExecutionSkeleton } from "../components/ExecutionSkeleton.tsx"
import { RunActions } from "../components/RunActions.tsx"
import { RunJournal } from "../components/RunJournal.tsx"
import { runRecord } from "../model/listings.ts"
import { workflowApp, workflowKey } from "../model/workflow.ts"

/**
 * The run's facts and actions, its saved steps when it is journaled, links to its logs and trace, then its activity
 * and details.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RunScreen() {
  const screen = useScreen()
  const { runId } = useParams({ from: "/_app/runs/$runId" })
  const link = buttonVariants({ variant: "secondary", size: "sm" })

  return (
    <QueryState atom={runAtom(runId)} name="run" pending={<ExecutionSkeleton />}>
      {(run) => (
        <Inspector
          {...screen}
          key={run.id}
          row={run}
          record={runRecord}
          related={runHistoryAtom(run.id)}
          controls={<RunActions run={run} />}
          fullPage
        >
          {(trace) => (
            <>
              {run.status === "running" && (
                <div className="mb-4 flex items-center gap-3 text-xs text-fg-muted tabular-nums">
                  <Progress className="flex-1" aria-label="Progress" max={100} value={run.progress} />
                  {run.progress}%
                </div>
              )}
              {run.journaled && <RunJournal run={run} />}
              <nav aria-label="Related records" className="mt-4 flex flex-wrap items-center gap-2 first:mt-0">
                <a
                  className={link}
                  href={screen.href("workflows", workflowKey({ app: workflowApp(run.app), name: run.job }))}
                >
                  <Workflow size={14} />View workflow
                </a>
                {run.parent != null && (
                  <a className={link} href={screen.href("runs", run.parent)}>
                    <ArrowUpRight size={14} />Parent run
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
            </>
          )}
        </Inspector>
      )}
    </QueryState>
  )
}
