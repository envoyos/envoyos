/**
 * Save a sequence from execution history without copying provider responses.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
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
import { Empty } from "@envoyos/ui/empty"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { useFormat } from "@envoyos/ui/format-provider"
import { ClockIcon, PlusIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { useForm } from "@tanstack/react-form"
import { Exit, Schema } from "effect"
import { AsyncResult, type Atom } from "effect/reactivity"
import { useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { Confirm } from "../../../components/Confirm.tsx"
import { PageColumn, PageHeader } from "../../../components/PageHeader.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { humanize } from "../../../lib/humanize.ts"
import { controlFlow, flowInputAtom, flowReceiptsAtom, flowsAtom, saveFlow } from "../atoms/flows.ts"
import { flowForm, type FlowFormValues, type FlowSchedule } from "../model/flowForm.ts"

function InputReview({ id }: { id: string }) {
  const input = useAtomValue(flowInputAtom(id))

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
      <pre className="max-h-36 overflow-auto rounded-md bg-field p-2 whitespace-pre-wrap wrap-anywhere">
        {JSON.stringify({ input: request.input, cursor: request.cursor }, null, 2)}
      </pre>
    </div>
  )
}

const schedules: ReadonlyArray<{ readonly id: typeof FlowSchedule.Type; readonly name: string }> = [
  { id: "manual", name: "On demand" },
  { id: "hourly", name: "Every hour" },
  { id: "daily", name: "Every 24 hours" },
  { id: "webhook.received", name: "Any verified webhook" },
  { id: "storage.upload.completed", name: "First app finishes an upload" },
  { id: "sync.updated", name: "First app finishes a sync" }
]

function CreateFlow({ close }: { close: () => void }) {
  const { notify } = useScreen()
  const format = useFormat()
  const save = useWrite(saveFlow)
  const [id] = useState(() => crypto.randomUUID())
  const [app, setApp] = useState("")
  const receipts = useAtomValue(flowReceiptsAtom(app))

  const calls = AsyncResult.isSuccess(receipts) ? receipts.value : []
  const defaultValues: FlowFormValues = {
    name: "",
    app: "",
    receipts: [],
    schedule: "manual",
    onFailure: "pause",
    background: false
  }
  const form = useForm({
    defaultValues,
    validators: { onChange: Schema.toStandardSchemaV1(flowForm(id)) },
    onSubmit: ({ value }) =>
      save.submit(Schema.decodeSync(flowForm(id))(value)).then((exit) => {
        if (Exit.isFailure(exit)) return

        notify("Request saved")
        close()
      })
  })
  const label = (receipt: string) => {
    const call = calls.find((item) => item.id === receipt)

    return call && humanize(call.operation) + " / " + (call.target ?? "") + " / " +
        format.when(call.started, Date.now())
  }

  // The first step sets the workflow's app. Removing every step lets another app's calls back in.
  function steps(next: ReadonlyArray<string>) {
    const first = next.length ? app || calls.find((item) => item.id === next[0])?.app || "" : ""
    setApp(first)
    form.setFieldValue("app", first)
    form.setFieldValue("receipts", next)
    form.setFieldValue("background", false)
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !save.pending) close()
      }}
    >
      <DialogContent className="sm:w-[540px]" showClose={!save.pending}>
        <DialogHeader>
          <DialogTitle>Save request</DialogTitle>
          <DialogDescription>
            Choose successful Console calls from the last 24 hours in the order they should run. Each step reuses its
            original input.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-4">
          <form.Field name="name">
            {(field) => (
              <Field invalid={!!fieldError(field.state.meta)}>
                <FieldLabel>Request name</FieldLabel>
                <Input
                  value={field.state.value}
                  maxLength={128}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.currentTarget.value)}
                  placeholder="Daily inbox check"
                />
                {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
              </Field>
            )}
          </form.Field>
          <form.Field name="receipts">
            {(field) => (
              <>
                {field.state.value.map((receipt, index) => (
                  <section key={receipt} className="grid min-w-0 gap-2 rounded-lg border border-hairline p-3">
                    <div className="flex items-center justify-between gap-3">
                      <span>{index + 1}. {label(receipt)}</span>
                      <Button
                        variant="ghost"
                        onClick={() => steps(field.state.value.filter((_, i) => i !== index))}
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
                  loading={AsyncResult.isInitial(receipts)}
                  options={calls.filter((call) => !field.state.value.includes(call.id)).map((call) => ({
                    id: call.id,
                    name: label(call.id) ?? call.id
                  }))}
                  disabled={field.state.value.length >= 20}
                  change={(receipt) => steps([...field.state.value, receipt])}
                />
                {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
              </>
            )}
          </form.Field>
          <form.Field name="app">
            {(field) =>
              fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
          </form.Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <form.Field name="schedule">
              {(field) => (
                <Choice
                  label="Run"
                  options={schedules}
                  value={field.state.value}
                  change={(value) => {
                    const chosen = schedules.find((item) => item.id === value)
                    if (!chosen) return

                    field.handleChange(chosen.id)
                    form.setFieldValue("background", false)
                  }}
                />
              )}
            </form.Field>
            <form.Field name="onFailure">
              {(field) => (
                <Choice
                  label="If a step fails"
                  options={[{ id: "pause", name: "Pause request" }, { id: "continue", name: "Wait for next run" }]}
                  value={field.state.value}
                  change={(value) => field.handleChange(value === "continue" ? "continue" : "pause")}
                />
              )}
            </form.Field>
          </div>
          <form.Field name="background">
            {(field) => (
              <Field invalid={!!fieldError(field.state.meta)}>
                <label className="flex items-start gap-2">
                  <Checkbox
                    checked={field.state.value}
                    onCheckedChange={(value) => field.handleChange(value === true)}
                  />
                  <span>
                    Allow these calls to run in the background.<span className="block text-xs text-fg-muted">
                      Writes still need your approval in execution history.
                    </span>
                  </span>
                </label>
                {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
              </Field>
            )}
          </form.Field>
          {AsyncResult.isFailure(receipts) && (
            <p role="alert" className="text-danger">Couldn’t load recent calls. Refresh the page to try again.</p>
          )}
          {save.result._tag === "Failure" && (
            <p role="alert" className="text-danger">
              {failureMessage(save.result) ?? "Couldn’t save. Verify access and use calls with current inputs."}
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          <DialogClose disabled={save.pending}>Cancel</DialogClose>
          <Button loading={save.pending} disabled={save.pending} onClick={() => void form.handleSubmit()}>
            Save request
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

type Flow = Atom.Success<typeof flowsAtom>[number]

const receipts = {
  run: "Run started",
  pause: "Request paused",
  enable: "Request enabled",
  delete: "Request deleted"
} as const

function FlowCard({ flow }: { flow: Flow }) {
  const { notify } = useScreen()
  const format = useFormat()
  const now = Date.now()
  const control = useWrite(controlFlow(flow.id))
  const [remove, confirm] = useState(false)

  const run = (action: keyof typeof receipts) => {
    void control.submit({ key: crypto.randomUUID(), action }).then((exit) => {
      if (!Exit.isSuccess(exit)) return

      confirm(false)
      notify(receipts[action])
    })
  }

  return (
    <details className="rounded-xl border border-hairline bg-panel">
      <summary className="cursor-pointer px-4 py-3">
        <span className="font-medium">{flow.name}</span>
        <span className="ml-3 text-xs text-fg-muted">
          {flow.enabled
            ? flow.nextAt
              ? "Next run " + format.when(flow.nextAt, now)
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
          <Button disabled={!flow.enabled || control.pending} onClick={() => run("run")}>Run now</Button>
          <Button
            variant="secondary"
            disabled={control.pending}
            onClick={() => run(flow.enabled ? "pause" : "enable")}
          >
            {flow.enabled ? "Pause" : "Enable"}
          </Button>
          <Button variant="ghost" disabled={control.pending} onClick={() => confirm(true)}>Delete</Button>
        </div>
        {remove && (
          <Confirm
            title={"Delete " + flow.name + "?"}
            action="Delete request"
            danger
            pending={control.pending}
            failure={control.failure &&
              (failureMessage(control.result) ?? "Couldn’t delete this request. Try again.")}
            onConfirm={() => run("delete")}
            onCancel={() => confirm(false)}
          >
            <p>Scheduled runs stop. Past results stay in history.</p>
          </Confirm>
        )}
        {!remove && control.result._tag === "Failure" && (
          <p role="alert" className="text-danger">
            {failureMessage(control.result) ?? "Couldn’t update this request. Try again."}
          </p>
        )}
        {flow.runs.map((item) => (
          <div className="grid gap-1 border-t border-hairline pt-2 text-xs" key={item.id}>
            <p>
              {format.when(item.updated, now)} {humanize(item.status)} {item.reason && humanize(item.reason)}
            </p>
            {item.receipts.map((receipt) => (
              <code className="text-fg-muted wrap-anywhere" key={receipt}>{receipt}</code>
            ))}
          </div>
        ))}
      </div>
    </details>
  )
}

/**
 * The owner's saved requests, each with its controls, and the dialog that saves a new one.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ToolFlows() {
  const list = useAtomValue(flowsAtom)
  const retry = useAtomRefresh(flowsAtom)
  const [creating, create] = useState(false)

  return (
    <PageColumn kind="list" className="mb-4 grid gap-2">
      <PageHeader
        title={
          <>
            <ClockIcon className="size-4 text-fg-muted" />Saved requests
          </>
        }
        actions={
          <Button variant="secondary" onClick={() => create(true)}>
            <PlusIcon />New request
          </Button>
        }
      />
      {creating && <CreateFlow close={() => create(false)} />}
      {AsyncResult.isSuccess(list) ?
        list.value.length ?
          list.value.map((flow) => <FlowCard key={flow.id} flow={flow} />) :
          (
            <Empty
              className="rounded-xl border border-hairline py-6"
              icon={<ClockIcon />}
              title="No saved requests"
              description="Save Console calls as a request to run them again or on a schedule."
              actions={<Button onClick={() => create(true)}>New request</Button>}
            />
          ) :
        AsyncResult.isFailure(list) ?
        (
          <div role="alert" className="flex flex-wrap items-center gap-2">
            Couldn’t load saved requests. Try again.
            <Button size="sm" variant="secondary" onClick={retry}>Try again</Button>
          </div>
        ) :
        <p role="status">Loading saved requests…</p>}
    </PageColumn>
  )
}
