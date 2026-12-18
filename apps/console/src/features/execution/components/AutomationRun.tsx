import type { Change, Inventory, Step } from "@envoyos/protocol/Automation"
import { Button } from "@envoyos/ui/button"
import { ArrowUpRight, ChevronRightIcon } from "@envoyos/ui/icons"
import { useState } from "react"
import { StatusValue } from "../../../components/Status.tsx"
import { humanize } from "../../../lib/records.ts"
import { TimelineStep } from "./TimelineStep.tsx"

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

/** @internal */
export function AutomationRun({ run, rule, act, busy, trace }: {
  run: Catalog["recent"][number]
  rule: Catalog["definitions"][number] | undefined
  act: (row: typeof Change.Type) => void
  busy: boolean
  trace: string
}) {
  const [open, setOpen] = useState(false)
  const current = rule?.revision === run.revision ? rule : undefined
  const approval = run.state === "approval"
  const expired = approval && run.due <= Date.now()
  const disabled = busy || !current || current.paused || expired
  const steps = current?.definition.steps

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
        {approval && !expired && (
          <div className="flex gap-2">
            {[false, true].map((approve) => (
              <Button
                key={String(approve)}
                variant={approve ? "primary" : "secondary"}
                disabled={disabled}
                onClick={() => act({ _tag: "decide", id: run.id, step: run.step, approve })}
              >
                {approve ? "Approve" : "Reject"}
              </Button>
            ))}
          </div>
        )}
        {run.state === "failed" && (
          <Button disabled={disabled} variant="secondary" onClick={() => act({ _tag: "replay", id: run.id })}>
            Retry step
          </Button>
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
