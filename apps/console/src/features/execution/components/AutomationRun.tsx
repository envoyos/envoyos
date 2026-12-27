/**
 * One recent automation run, its timeline and its actions.
 * @stability unstable
 * @since 0.0.1
 */
import type { Inventory, Step } from "@envoyos/protocol/Automation"
import { AppLabel, AppMark } from "@envoyos/react-host/AppLabel"
import { useNow } from "@envoyos/react/Browser"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { ArrowUpRight, ChevronRightIcon } from "@envoyos/ui/icons"
import { useState } from "react"

import { StatusValue } from "../../../components/Status.tsx"
import { TimelineStep } from "../../../components/TimelineStep.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { display } from "../../../lib/displayValue.ts"
import { humanize } from "../../../lib/humanize.ts"
import { changeRule } from "../atoms/automations.ts"
import { automationActions, type AutomationRun as Run } from "../model/automationActions.ts"
import { ActionConfirm } from "./ActionConfirm.tsx"

type Catalog = typeof Inventory.Type

function stepName(step: typeof Step.Type) {
  if (step._tag === "operation") return humanize(step.operation)
  if (step._tag === "connection") return humanize(step.operation)

  return {
    scan: "Scan file",
    ocr: "Extract text",
    approval: "Ask me first",
    wait: "Wait",
    generate: "Write with AI",
    notify: "Notify me"
  }[step._tag]
}

// What the decision lets run: the step's app, operation and inputs.
function StepDigest({ step, label }: { step: typeof Step.Type; label: string }) {
  const inputs = step._tag === "operation" || step._tag === "connection" ? Object.entries(step.mapping) : []

  return (
    <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs [&_dt]:text-fg-muted [&_dd]:wrap-anywhere">
      {step._tag === "operation" && (
        <>
          <dt>Application</dt>
          <dd>
            <AppLabel app={step.app} />
          </dd>
        </>
      )}
      <dt>{label}</dt>
      <dd>{stepName(step)}</dd>
      {inputs.map(([name, value]) => (
        <div key={name} className="contents">
          <dt>{humanize(name)}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * Approve, reject and retry confirm first, as on the Approvals page and the run journal. A rule changed since the run
 * disables its actions. `trace` is absent when the run recorded none.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AutomationRun({ run, rule, trace }: {
  run: Run
  rule: Catalog["definitions"][number] | undefined
  trace: string | undefined
}) {
  const { notify } = useScreen()
  const format = useFormat()
  const decide = useWrite(changeRule(run.id))
  const [open, setOpen] = useState(false)
  const [confirming, confirm] = useState<"approve" | "reject" | "replay">()
  const current = rule?.revision === run.revision ? rule : undefined
  // The deadline passes while the page is open, so the check follows a clock instead of the render time.
  const now = useNow(60_000)
  const expired = run.state === "approval" && run.due <= now.getTime()
  const disabled = decide.pending || !current || current.paused || expired
  const steps = current?.definition.steps
  // The step a decision releases or stops is the one after the approval step. A retry runs the failed step again.
  const next = steps?.[confirming === "replay" ? run.step : run.step + 1]
  const close = () => confirm(undefined)

  return (
    <li className="px-4 py-2.5 text-[13px]">
      <div className="flex min-h-8 flex-wrap items-center gap-3">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="focus-ring group flex min-w-0 grow items-center gap-2 rounded-md text-left"
        >
          <ChevronRightIcon size={14} className="shrink-0 text-icon-muted group-aria-expanded:rotate-90" />
          {rule && <AppMark app={rule.definition.source} />}
          <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-medium wrap-anywhere group-hover:underline">
              {rule?.definition.name ?? "Removed automation"}
            </span>
            <StatusValue name={expired ? "Expired" : run.state} />
          </span>
        </button>
        <time
          className="text-xs text-fg-muted tabular"
          dateTime={new Date(run.created).toISOString()}
          title={format.dateTime(run.created, { seconds: true })}
        >
          {display("created", run.created, format)}
        </time>
        {automationActions.approve.available(run) && !expired && (
          <div className="flex gap-2">
            {(["reject", "approve"] as const).map((name) => (
              <Button
                key={name}
                size="sm"
                variant={name === "approve" ? "primary" : "secondary"}
                disabled={disabled}
                onClick={() => {
                  decide.reset()
                  confirm(name)
                }}
              >
                {automationActions[name].label}
              </Button>
            ))}
          </div>
        )}
        {automationActions.replay.available(run) && (
          <Button
            size="sm"
            disabled={disabled}
            variant="secondary"
            onClick={() => {
              decide.reset()
              confirm("replay")
            }}
          >
            {automationActions.replay.label}
          </Button>
        )}
        {confirming && (
          <ActionConfirm
            action={automationActions[confirming]}
            title={automationActions[confirming].question}
            write={decide}
            input={confirming === "replay"
              ? { _tag: "replay", id: run.id }
              : { _tag: "decide", id: run.id, step: run.step, approve: confirming === "approve" }}
            cancel={close}
            done={() => {
              close()
              notify(automationActions[confirming].receipt)
            }}
          >
            <p>{rule?.definition.name ?? "Removed automation"}</p>
            {confirming === "replay" && (
              <p>
                Retry only if you checked that the step did not finish. Retrying a finished step can send a notification
                or change an app's data again.
              </p>
            )}
            {next && <StepDigest step={next} label={confirming === "replay" ? "Step" : "Next step"} />}
          </ActionConfirm>
        )}
      </div>
      {open && (
        <div className="mt-3 grid gap-4 pl-[22px] text-xs">
          <ol>
            {run.history.map((item, position) => {
              const step = steps?.[item.step]
              return (
                <TimelineStep
                  key={position}
                  name={step ? stepName(step) : "Step " + (item.step + 1)}
                  outcome={item.outcome === "approval" ? "Needs approval" : humanize(item.outcome)}
                  at={item.at}
                />
              )
            })}
          </ol>
          {trace && (
            <a className="focus-ring inline-flex w-fit items-center gap-1 text-fg-muted hover:text-fg" href={trace}>
              View trace <ArrowUpRight size={14} />
            </a>
          )}
        </div>
      )}
    </li>
  )
}
