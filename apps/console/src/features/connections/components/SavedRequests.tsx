/**
 * Requests the owner saved to run again, by hand or on their own.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { DropdownMenuItem } from "@envoyos/ui/dropdown-menu"
import { useFormat } from "@envoyos/ui/format-provider"
import { ClockIcon } from "@envoyos/ui/icons"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { Exit } from "effect"
import { AsyncResult, type Atom } from "effect/reactivity"
import { useState } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { RowMenu } from "../../../components/RowMenu.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { humanize } from "../../../lib/humanize.ts"
import { controlFlow, flowsAtom } from "../atoms/flows.ts"
import { flowSchedules } from "../model/flowForm.ts"
import { requestStatus } from "../model/toolOperation.ts"

type Flow = Atom.Success<typeof flowsAtom>[number]

const receipts = {
  run: "Run started",
  pause: "Request paused",
  enable: "Request resumed",
  delete: "Request deleted"
} as const

function Steps({ flow, close }: { flow: Flow; close: () => void }) {
  const { href } = useScreen()
  const format = useFormat()

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent className="sm:w-[480px]">
        <DialogHeader>
          <DialogTitle>{flow.name}</DialogTitle>
        </DialogHeader>
        <DialogBody className="grid grid-cols-1 gap-5">
          <SettingsList title="Steps" level={3}>
            {flow.steps.map((step, index) => (
              <SettingsRow
                key={index}
                title={index + 1 + ". " + humanize(step.operation)}
                hint={step.account + ", " + step.target}
              />
            ))}
          </SettingsList>
          <SettingsList title="Runs" level={3}>
            {flow.runs.map((run) => (
              <SettingsRow
                key={run.id}
                title={format.when(run.updated, Date.now())}
                hint={run.reason ? humanize(run.reason) : undefined}
              >
                {run.receipts.map((receipt, index) => (
                  <a
                    key={receipt}
                    className="text-xs text-fg-muted underline-offset-2 hover:underline"
                    href={href("executions", receipt)}
                  >
                    Step {index + 1}
                  </a>
                ))}
                <StatusValue name={requestStatus(run.status)} />
              </SettingsRow>
            ))}
            {!flow.runs.length && <p className="px-4 py-4 text-[13px] text-fg-muted">It hasn’t run yet.</p>}
          </SettingsList>
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}

function SavedRequest({ flow }: { flow: Flow }) {
  const { notify } = useScreen()
  const format = useFormat()
  const control = useWrite(controlFlow(flow.id))
  const [open, setOpen] = useState<"steps" | "delete">()

  const { trigger } = flow
  const [last] = flow.runs
  const when = !flow.enabled
    ? "Paused"
    : flow.nextAt
    ? "Runs " + format.ago(flow.nextAt, Date.now())
    : flowSchedules.find((item) => item.id === (trigger.kind === "event" ? trigger.event : "manual"))?.name
  const run = (action: keyof typeof receipts) =>
    void control.submit({ key: crypto.randomUUID(), action }).then((exit) => {
      if (Exit.isFailure(exit)) return

      setOpen(undefined)
      notify(receipts[action])
    })

  return (
    <SettingsRow
      icon={<ClockIcon />}
      title={<span className="truncate">{flow.name}</span>}
      hint={open === "delete" ? when : control.message() ?? when}
    >
      {last && <StatusValue name={requestStatus(last.status)} />}
      <Button
        size="sm"
        variant="secondary"
        aria-label={"Run now, " + flow.name}
        disabled={!flow.enabled || control.pending}
        onClick={() => run("run")}
      >
        Run now
      </Button>
      <RowMenu label={flow.name}>
        <DropdownMenuItem onSelect={() => setOpen("steps")}>Steps and runs</DropdownMenuItem>
        <DropdownMenuItem disabled={control.pending} onSelect={() => run(flow.enabled ? "pause" : "enable")}>
          {flow.enabled ? "Pause" : "Resume"}
        </DropdownMenuItem>
        <DropdownMenuItem destructive onSelect={() => setOpen("delete")}>Delete</DropdownMenuItem>
      </RowMenu>
      {open === "steps" && <Steps flow={flow} close={() => setOpen(undefined)} />}
      {open === "delete" && (
        <Confirm
          title={"Delete " + flow.name + "?"}
          action="Delete"
          danger
          pending={control.pending}
          failure={control.message()}
          onConfirm={() => run("delete")}
          onCancel={() => setOpen(undefined)}
        >
          <p>It stops running. Past requests stay in the list.</p>
        </Confirm>
      )}
    </SettingsRow>
  )
}

/**
 * The saved requests as one card. Nothing shows until the owner saves one.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SavedRequests() {
  const list = useAtomValue(flowsAtom)
  const retry = useAtomRefresh(flowsAtom)

  if (AsyncResult.isFailure(list)) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-2 text-[13px] text-fg-muted">
        Couldn’t load saved requests.
        <Button size="sm" variant="secondary" onClick={retry}>Try again</Button>
      </div>
    )
  }
  if (!AsyncResult.isSuccess(list) || !list.value.length) return null

  return (
    <SettingsList title="Saved requests">
      {list.value.map((flow) => <SavedRequest key={flow.id} flow={flow} />)}
    </SettingsList>
  )
}
