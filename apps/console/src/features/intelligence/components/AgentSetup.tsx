/**
 * A template populates an editable draft and never selects a tool.
 * @stability unstable
 * @since 0.0.1
 */
import { agentApplication } from "@envoyos/api/Agents"
import { definition } from "@envoyos/protocol/Agents"
import { AppMark, appName } from "@envoyos/react-host/AppLabel"
import { useMutation, useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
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
import { ChevronRightIcon, OrbitIcon, PlusIcon } from "@envoyos/ui/icons"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Schema } from "effect"
import { useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { type Entry, humanize } from "../../../lib/records.ts"
import { AgentForm } from "./AgentForm.tsx"

/** @internal */
export function AgentSetup({ current, close }: { current?: Entry; close: () => void }) {
  const { operator, view } = useScreen()
  const apps = useQuery(operator.detail(view))
  const models = useQuery(operator.list({ ...view, page: "models", id: "", before: "" }))
  const bindings = useQuery(operator.list({ ...view, page: "bindings", id: "", before: "" }))
  const [selected, setSelected] = useState("")
  const [start, setStart] = useState<string>()
  const [saving, setSaving] = useState(false)
  const choices = apps.result._tag === "Success" ? apps.result.value.filter(Schema.is(agentApplication)) : []
  const app = choices.find((item) => item.id === (current?.app ?? (selected || view.app || choices[0]?.id)))
  const initial = Schema.is(definition)(current?.definition) ? current.definition : undefined
  const template = app?.templates.find((item) => item.name === start)
  const editing = !!initial || start !== undefined

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) close()
      }}
    >
      <DialogContent className="sm:w-[580px]" showClose={!saving}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <OrbitIcon size={17} />
            {current ? "Edit agent" : "New agent"}
          </DialogTitle>
          {editing && app && (
            <DialogDescription>
              {app.installed ? app.name : appName(app.id)}
              {template ? " / " + humanize(template.name) : ""}
            </DialogDescription>
          )}
        </DialogHeader>
        {apps.result._tag === "Failure" || models.result._tag === "Failure" || bindings.result._tag === "Failure" ?
          (
            <DialogBody>
              <p role="alert">Couldn’t load agent settings.</p>
              <Button
                className="mt-3"
                onClick={() => {
                  apps.refresh()
                  models.refresh()
                  bindings.refresh()
                }}
              >
                Retry
              </Button>
            </DialogBody>
          )
          : apps.result._tag === "Initial" ?
          (
            <DialogBody>
              <SkeletonBox width="100%" height={144} />
            </DialogBody>
          )
          : !editing ?
          (
            <DialogBody className="grid gap-4">
              <Choice
                label="Application"
                value={app?.id ?? ""}
                change={setSelected}
                options={choices.map((item) => ({
                  id: item.id,
                  name: item.installed ? item.name : appName(item.id),
                  icon: <AppMark app={item.id} />
                }))}
              />
              {app ?
                (
                  <div className="grid gap-2">
                    {app.templates.length > 0 && <h3 className="text-xs text-fg-muted">Templates from {app.name}</h3>}
                    {app.templates.map((item) => (
                      <button
                        type="button"
                        key={item.name}
                        className="focus-ring flex items-center gap-3 rounded-xl border border-hairline p-3 text-left hover:bg-hover"
                        onClick={() => setStart(item.name)}
                      >
                        <AppMark app={app.id} />
                        <span className="grid min-w-0 flex-1 gap-1 wrap-anywhere">
                          <span className="font-medium">{humanize(item.name)}</span>
                          <span className="text-xs text-fg-muted">{item.description}</span>
                        </span>
                        <ChevronRightIcon size={16} className="text-fg-muted" />
                      </button>
                    ))}
                    <Button variant="secondary" className="mt-2" onClick={() => setStart("")}>
                      <PlusIcon />Create custom agent
                    </Button>
                  </div>
                ) :
                <p>Enable agent runs and model access for an app first.</p>}
            </DialogBody>
          ) :
          !app || (start && !template) ?
          <DialogBody>This app or template is no longer available.</DialogBody>
          : models.result._tag === "Initial" || bindings.result._tag === "Initial" ?
          (
            <DialogBody>
              <SkeletonBox width="100%" height={280} />
            </DialogBody>
          )
          : (
            <AgentForm
              app={app}
              template={template}
              initial={initial}
              current={current}
              models={models.result.value}
              bindings={bindings.result.value}
              close={close}
              back={() => setStart(undefined)}
              saving={setSaving}
            />
          )}
      </DialogContent>
    </Dialog>
  )
}

/** @internal */
export function RevokeAgent({ row, close }: { row: Entry; close: () => void }) {
  const { operator } = useScreen()
  const { result, submit } = useMutation(operator.command("revokeAgent"))
  const [started, setStarted] = useState(false)

  useSavedChange(started && !result.waiting && result._tag === "Success", "Agent revoked", close)

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !result.waiting) close()
      }}
    >
      <DialogContent showClose={!result.waiting}>
        <DialogHeader>
          <DialogTitle>Revoke {String(row.name)}?</DialogTitle>
          <DialogDescription>The app will lose access to this agent. Run history stays available.</DialogDescription>
        </DialogHeader>
        {started && result._tag === "Failure" && (
          <DialogBody role="alert">Couldn’t revoke this revision. Refresh and try again.</DialogBody>
        )}
        <DialogFooter>
          <DialogClose disabled={result.waiting}>Cancel</DialogClose>
          <Button
            variant="danger"
            loading={result.waiting}
            onClick={() => {
              setStarted(true)
              submit({ key: crypto.randomUUID(), value: "", row })
            }}
          >
            Revoke agent
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
