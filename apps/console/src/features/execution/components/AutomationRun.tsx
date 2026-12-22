/**
 * One recent automation run, its timeline and its actions.
 * @stability unstable
 * @since 0.0.1
 */
import type { Change, Inventory, Step } from "@envoyos/protocol/Automation"
import { Button } from "@envoyos/ui/button"
import { ArrowUpRight, ChevronRightIcon } from "@envoyos/ui/icons"
import { useState } from "react"

import { StatusValue } from "../../../components/Status.tsx"
import { TimelineStep } from "../../../components/TimelineStep.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { humanize } from "../../../lib/humanize.ts"
import { changeRule } from "../atoms/automations.ts"
import { automationActions, type AutomationRun as Run } from "../model/automationActions.ts"
import { ActionConfirm } from "./ActionConfirm.tsx"

type Catalog = typeof Inventory.Type

function stepName(step: typeof Step.Type) {
  if (step._tag === "job") return humanize(step.job)
  if (step._tag === "connection") return humanize(step.operation)
  return {
    scan: "Scan file",
    ocr: "Extract text",
    approval: "Request approval",
    wait: "Wait",
    generate: "Generate text",
    notify: "Notify owner"
  }[step._tag]
}

/**
 * Approve and reject confirm first, as on the Approvals page. A rule changed since the run disables its actions.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AutomationRun({ run, rule, act, busy, trace }: {
  run: Run
  rule: Catalog["definitions"][number] | undefined
  act: (row: typeof Change.Type) => unknown
  busy: boolean
  trace: string
}) {
  const { notify } = useScreen()
  const decide = useWrite(changeRule)
  const [open, setOpen] = useState(false)
  const [confirming, confirm] = useState<"approve" | "reject">()
  const current = rule?.revision === run.revision ? rule : undefined
  const expired = run.state === "approval" && run.due <= Date.now()
  const disabled = busy || !current || current.paused || expired
  const steps = current?.definition.steps
  const close = () => confirm(undefined)

  return (
    <li className="px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="focus-ring group flex min-w-0 grow items-center gap-2 rounded-md text-left"
        >
          <ChevronRightIcon size={14} className="shrink-0 text-icon-muted group-aria-expanded:rotate-90" />
          <span className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="font-medium wrap-anywhere group-hover:underline">
              {rule?.definition.name ?? "Removed automation"}
            </span>
            <StatusValue name={expired ? "Expired" : run.state} />
          </span>
        </button>
        {automationActions.approve.available(run) && !expired && (
          <div className="flex gap-2">
            {(["reject", "approve"] as const).map((name) => (
              <Button
                key={name}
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
          <Button disabled={disabled} variant="secondary" onClick={() => act({ _tag: "replay", id: run.id })}>
            {automationActions.replay.label}
          </Button>
        )}
        {confirming && (
          <ActionConfirm
            action={automationActions[confirming]}
            write={decide}
            input={{ _tag: "decide", id: run.id, step: run.step, approve: confirming === "approve" }}
            cancel={close}
            done={() => {
              close()
              notify(automationActions[confirming].receipt)
            }}
          >
            <p>{rule?.definition.name ?? "Removed automation"}</p>
          </ActionConfirm>
        )}
      </div>
      {open && (
        <div className="mt-3 grid gap-4 pl-[22px] text-xs">
          <ol>
            {run.history.map((item, i) => {
              const step = steps?.[item.step]
              return (
                <TimelineStep
                  key={i}
                  name={step ? stepName(step) : "Step " + (item.step + 1)}
                  outcome={item.outcome === "approval" ? "Awaiting approval" : humanize(item.outcome)}
                  at={item.at}
                />
              )
            })}
          </ol>
          <a className="focus-ring inline-flex w-fit items-center gap-1 text-fg-muted hover:text-fg" href={trace}>
            View trace <ArrowUpRight size={11} />
          </a>
        </div>
      )}
    </li>
  )
}
