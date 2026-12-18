/**
 * Save a sequence from execution history without copying provider responses.
 * @stability unstable
 * @since 0.0.1
 */
import { useMutation } from "@envoyos/react/Requests"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import { ClockIcon, PlusIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { useState } from "react"
import { Choice } from "../../../components/Choice.tsx"
import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize } from "../../../lib/records.ts"
import { flowInput, flows } from "../atoms/connections.ts"

function InputReview({ id }: { id: string }) {
  const { operator } = useScreen()
  const input = useAtomValue(operator.toolPreview?.input(id) ?? flowInput(id))
  if (input._tag !== "Success") {
    return (
      <p role="status">
        {input._tag === "Failure"
          ? "Input unavailable. Verify your session or run the tool again."
          : "Checking access…"}
      </p>
    )
  }
  const { account, target, request } = input.value
  return (
    <div className="grid gap-1 text-xs">
      <span className="text-fg-muted">{account} / {target}</span>
      <pre className="max-h-36 overflow-auto rounded-md bg-field p-2 whitespace-pre-wrap wrap-anywhere">{JSON.stringify({input:request.input,cursor:request.cursor},null,2)}</pre>
    </div>
  )
}

function CreateFlow({ close }: { close: () => void }) {
  const { rows, operator } = useScreen()
  const save = useMutation(operator.command("saveFlow"))
  const [id] = useState(() => crypto.randomUUID())
  const [receipts, set] = useState<Array<string>>([])
  const [name, rename] = useState("")
  const [when, schedule] = useState("manual")
  const [failure, policy] = useState("pause")
  const [background, grant] = useState(false)
  const options = rows.filter((row) => row.source === "owner" && row.state === "completed").map((row) => ({
    id: String(row.id),
    name: humanize(String(row.operation)) + " / " + String(row.target) + " / " +
      new Date(Number(row.started)).toLocaleString()
  }))
  const app = String(rows.find((row) => row.id === receipts[0])?.app)
  const trigger = when === "manual"
    ? { kind: when }
    : when === "daily" || when === "hourly"
    ? { kind: "interval", everyMs: when === "daily" ? 86400000 : 3600000 }
    : { kind: "event", event: when, app: when === "webhook.received" ? "system" : app }
  useSavedChange(save.result._tag === "Success" && !save.result.waiting, "Workflow saved", close)
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent className="sm:w-[540px]">
        <DialogHeader>
          <DialogTitle>Save workflow</DialogTitle>
          <DialogDescription>
            Choose successful Console calls from the last 24 hours in the order they should run. Each step reuses its
            original input.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-4">
          <label className="grid gap-1.5">
            Workflow name<Input
              value={name}
              maxLength={128}
              onChange={(event) => rename(event.target.value)}
              placeholder="Daily inbox check"
            />
          </label>
          {receipts.map((receipt, index) => (
            <section key={index} className="grid min-w-0 gap-2 rounded-lg border border-hairline p-3">
              <div className="flex items-center justify-between gap-3">
                <span>{index + 1}. {options.find((item) => item.id === receipt)?.name}</span>
                <Button
                  variant="ghost"
                  onClick={() => {
                    set(receipts.filter((_, i) => i !== index))
                    grant(false)
                  }}
                >
                  Remove
                </Button>
              </div>
              <InputReview id={receipt} />
            </section>
          ))}
          <Choice
            label="Add a step"
            value=""
            options={options}
            disabled={receipts.length >= 20}
            change={(receipt) => {
              set([...receipts, receipt])
              grant(false)
            }}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Choice
              label="Run"
              options={[
                { id: "manual", name: "On demand" },
                { id: "hourly", name: "Every hour" },
                { id: "daily", name: "Every 24 hours" },
                { id: "webhook.received", name: "Any verified webhook" },
                { id: "storage.upload.completed", name: "First app finishes an upload" },
                { id: "sync.updated", name: "First app finishes a sync" }
              ]}
              value={when}
              change={(value) => {
                schedule(value)
                grant(false)
              }}
            />
            <Choice
              label="If a step fails"
              options={[{ id: "pause", name: "Pause workflow" }, { id: "continue", name: "Wait for next run" }]}
              value={failure}
              change={policy}
            />
          </div>
          <label className="flex items-start gap-2">
            <Checkbox checked={background} onCheckedChange={(value) => grant(value === true)} />
            <span>
              Allow these calls to run in the background.<span className="block text-xs text-fg-muted">
                Writes still need your approval in execution history.
              </span>
            </span>
          </label>
          {save.result._tag === "Failure" && (
            <p role="alert">Couldn’t save. Verify access and use calls with current inputs.</p>
          )}
        </DialogBody>
        <DialogFooter>
          <DialogClose>Cancel</DialogClose>
          <Button
            loading={save.result.waiting}
            disabled={save.result.waiting || !name.trim() || !background || !receipts.length}
            onClick={() =>
              save.submit({ key: id, row: { id, name, receipts, background, trigger, onFailure: failure }, value: "" })}
          >
            Save workflow
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** @internal */
export function ToolFlows() {
  const { operator } = useScreen()
  const list = useAtomValue(operator.toolPreview?.flows ?? flows)
  const [creating, create] = useState(false)
  const [remove, confirm] = useState("")
  const control = useMutation(operator.command("controlFlow"))
  useSavedChange(control.result._tag === "Success" && !control.result.waiting, "Workflow updated")
  const run = (id: string, action: string) => {
    const key = crypto.randomUUID()
    control.submit({ row: { key, id, action }, key, value: "" })
    confirm("")
  }
  return (
    <section className="mb-4 grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-medium">
          <ClockIcon className="size-4 text-fg-muted" />Saved workflows
        </h2>
        <Button variant="secondary" onClick={() => create(true)}>
          <PlusIcon />New workflow
        </Button>
      </div>
      {creating && <CreateFlow close={() => create(false)} />}
      {list._tag === "Success" ?
        list.value.map((flow) => (
          <details key={flow.id} className="rounded-xl border border-hairline bg-panel">
            <summary className="cursor-pointer px-4 py-3">
              <span className="font-medium">{flow.name}</span>
              <span className="ml-3 text-xs text-fg-muted">
                {flow.enabled
                  ? flow.nextAt
                    ? "Next run " + new Date(flow.nextAt).toLocaleString()
                    : flow.trigger.kind === "event"
                    ? humanize(flow.trigger.event)
                    : "On demand"
                  : "Paused"}
              </span>
              {flow.runs[0] && <span className="float-right text-xs">{humanize(flow.runs[0].status)}</span>}
            </summary>
            <div className="grid gap-3 border-t border-hairline p-4">
              {flow.steps.map((step, i) => (
                <p key={i}>
                  {i + 1}. {humanize(step.operation)}{" "}
                  <span className="ml-2 text-fg-muted">{step.account} / {step.target}</span>
                </p>
              ))}
              <div className="flex flex-wrap gap-2">
                <Button disabled={!flow.enabled || control.result.waiting} onClick={() => run(flow.id, "run")}>
                  Run now
                </Button>
                <Button
                  variant="secondary"
                  disabled={control.result.waiting}
                  onClick={() => run(flow.id, flow.enabled ? "pause" : "enable")}
                >
                  {flow.enabled ? "Pause" : "Enable"}
                </Button>
                <Button
                  variant="ghost"
                  disabled={control.result.waiting}
                  onClick={() => remove === flow.id ? run(flow.id, "delete") : confirm(flow.id)}
                >
                  {remove === flow.id ? "Confirm deletion" : "Delete"}
                </Button>
              </div>
              {flow.runs.map((item) => (
                <div className="grid gap-1 border-t border-hairline pt-2 text-xs" key={item.id}>
                  <p>
                    {new Date(item.updated).toLocaleString()} {humanize(item.status)}{" "}
                    {item.reason && humanize(item.reason)}
                  </p>
                  {item.receipts.map((receipt) => (
                    <code className="text-fg-muted wrap-anywhere" key={receipt}>{receipt}</code>
                  ))}
                </div>
              ))}
            </div>
          </details>
        )) :
        (
          <p role="status">
            {list._tag === "Failure" ? "Couldn’t load workflows. Refresh to try again." : "Loading workflows…"}
          </p>
        )}
      {control.result._tag === "Failure" && (
        <p role="alert">Couldn’t update the workflow. Verify your session and try again.</p>
      )}
    </section>
  )
}
