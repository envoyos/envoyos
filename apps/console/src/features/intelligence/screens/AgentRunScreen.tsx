/**
 * One agent run: its answer, its cost and its steps.
 * @stability unstable
 * @since 0.0.1
 */
import type { AgentRunDetail } from "@envoyos/api/Agents"
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { buttonVariants } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { useFormat } from "@envoyos/ui/format-provider"
import { Identifier } from "@envoyos/ui/identifier"
import { Progress } from "@envoyos/ui/progress"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { useParams } from "@tanstack/react-router"
import type { ReactNode } from "react"

import { QueryState } from "../../../components/QueryState.tsx"
import { TimelineStep } from "../../../components/TimelineStep.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { agentRunAtom } from "../atoms/agents.ts"
import { isActive } from "../components/StopRun.tsx"
import { stepText, stopReason } from "../model/agentRunText.ts"

const card = "panel-surface min-w-0 rounded-xl bg-panel p-4 shadow-card"

/**
 * Lead with what the run answered or why it stopped, then what it cost and each step.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AgentRunScreen() {
  const { runId } = useParams({ from: "/_app/agent-runs/$runId" })

  return (
    <QueryState atom={agentRunAtom(runId)} name="agent run" pending={<SkeletonBox width="100%" height={280} />}>
      {(run) => (
        <div className="grid min-w-0 gap-3 text-[13px]">
          <Outcome run={run} />
          <Summary run={run} />
          {run.steps.length > 0 && (
            <section className={card}>
              <h3 className="mb-3 font-medium text-ink">Steps</h3>
              <ol>
                {run.steps.map((step) => {
                  const { name, outcome } = stepText(step)

                  return (
                    <TimelineStep
                      key={step.generation + step.kind + step.created}
                      name={name}
                      outcome={outcome}
                      at={step.created}
                    />
                  )
                })}
              </ol>
            </section>
          )}
          <MoreDetails run={run} />
        </div>
      )}
    </QueryState>
  )
}

type Run = typeof AgentRunDetail.Type

function Outcome({ run }: { run: Run }) {
  const { href } = useScreen()
  const reason = stopReason(run)

  // The receipt or call the run waits on opens where the owner approves it.
  const review = run.receipt ? href("executions", run.receipt) : run.call ? href("runs", run.call) : undefined

  if (reason) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-danger-tint px-4 py-3 text-danger-fg"
      >
        {reason}
        {review && <a className="focus-ring rounded-sm underline" href={review}>See the step</a>}
      </div>
    )
  }
  if (run.status === "waiting_approval") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-warning-tint px-4 py-3 text-warning-fg">
        It needs your OK to go on.
        <a className={buttonVariants({ size: "sm", variant: "secondary" })} href={review ?? href("approvals")}>
          Review
        </a>
      </div>
    )
  }
  if (!run.answer) return null

  return (
    <section className={card}>
      <h3 className="mb-1.5 text-xs text-fg-muted">Answer</h3>
      <p className="max-w-prose leading-relaxed whitespace-pre-line wrap-anywhere">{run.answer}</p>
    </section>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid content-start gap-0.5">
      <dt className="text-xs text-fg-muted">{label}</dt>
      <dd className="flex min-w-0 tabular-nums">{children}</dd>
    </div>
  )
}

function Summary({ run }: { run: Run }) {
  const format = useFormat()
  const now = Date.now()
  const active = isActive(run)

  return (
    <section className={card + " grid gap-4"}>
      <dl className="grid grid-cols-2 gap-4 @min-[560px]:grid-cols-4">
        <Fact label="App">
          <AppLabel app={run.app} />
        </Fact>
        <Fact label="Started">{format.when(run.created, now)}</Fact>
        <Fact label={active ? "Has until" : "Took"}>
          {active ? format.when(run.deadline, now) : format.duration(run.updated - run.created)}
        </Fact>
        <Fact label="Tools used">{format.number(run.calls)}</Fact>
      </dl>
      <div className="grid gap-2 text-xs text-fg-muted tabular-nums">
        <p>
          <span className="text-fg" title={format.money(run.cost, { exact: true })}>{format.money(run.cost)}</span>
          {" spent of " + format.money(run.budget)}
        </p>
        {run.budget > 0 && (
          <Progress
            aria-label="Cost limit used"
            max={1}
            size="sm"
            tone={run.cost >= run.budget ? "danger" : "accent"}
            value={Math.min(1, run.cost / run.budget)}
          />
        )}
      </div>
    </section>
  )
}

function MoreDetails({ run }: { run: Run }) {
  const { href } = useScreen()
  const format = useFormat()

  return (
    <Disclosure label="More details" className="px-1">
      <dl className="grid gap-4 pb-1 @min-[560px]:grid-cols-2">
        <Fact label="Run ID">
          <Identifier value={run.id} />
        </Fact>
        <Fact label="Agent ID">
          <Identifier value={run.agent} href={href("agents")} />
        </Fact>
        {run.parent && (
          <Fact label="Started by">
            <Identifier value={run.parent} href={href("agent-runs", run.parent)} />
          </Fact>
        )}
        <Fact label="Turns">{format.number(run.turn)}</Fact>
        <Fact label="Agent version">{format.number(run.revision)}</Fact>
        <Fact label="Deleted from this list">{format.when(run.expires, Date.now())}</Fact>
      </dl>
    </Disclosure>
  )
}
