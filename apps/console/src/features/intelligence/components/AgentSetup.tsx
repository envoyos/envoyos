/**
 * A template populates an editable draft and never selects a tool.
 * @stability unstable
 * @since 0.0.1
 */
import type { AgentSummary } from "@envoyos/api/Agents"
import { AppMark, appName } from "@envoyos/react-host/AppLabel"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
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
import { Exit } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { humanize } from "../../../lib/humanize.ts"
import { agentBindingsAtom, agentSetupAtom, revokeAgent } from "../atoms/agents.ts"
import { profilesAtom } from "../atoms/profiles.ts"
import { AgentForm } from "./AgentForm.tsx"

type Agent = typeof AgentSummary.Type

/**
 * Picks an app and template, then opens the agent form to create or edit an agent.
 * @internal
 */
export function AgentSetup({ current, close }: { current?: Agent; close: () => void }) {
  const { view } = useScreen()
  const apps = useAtomValue(agentSetupAtom)
  const models = useAtomValue(profilesAtom)
  const bindings = useAtomValue(agentBindingsAtom)
  const refreshApps = useAtomRefresh(agentSetupAtom)
  const refreshModels = useAtomRefresh(profilesAtom)
  const refreshBindings = useAtomRefresh(agentBindingsAtom)

  const [selected, setSelected] = useState("")
  const [start, setStart] = useState<string>()
  const [saving, setSaving] = useState(false)

  const choices = AsyncResult.isSuccess(apps) ? apps.value : []
  const app = choices.find((item) => item.id === (current?.app ?? (selected || view.app || choices[0]?.id)))
  const initial = current?.definition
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
        {AsyncResult.isFailure(apps) || AsyncResult.isFailure(models) || AsyncResult.isFailure(bindings) ?
          (
            <DialogBody>
              <p role="alert">Couldn’t load agent settings.</p>
              <Button
                className="mt-3"
                onClick={() => {
                  refreshApps()
                  refreshModels()
                  refreshBindings()
                }}
              >
                Retry
              </Button>
            </DialogBody>
          )
          : !AsyncResult.isSuccess(apps) ?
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
          : !AsyncResult.isSuccess(models) || !AsyncResult.isSuccess(bindings) ?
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
              models={models.value}
              bindings={bindings.value}
              close={close}
              back={() => setStart(undefined)}
              saving={setSaving}
            />
          )}
      </DialogContent>
    </Dialog>
  )
}

/**
 * Confirms and revokes an agent, which stops its future runs.
 * @internal
 */
export function RevokeAgent({ agent, close }: { agent: Agent; close: () => void }) {
  const { notify } = useScreen()
  const revoke = useWrite(revokeAgent(agent.id))

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !revoke.pending) close()
      }}
    >
      <DialogContent showClose={!revoke.pending}>
        <DialogHeader>
          <DialogTitle>Revoke {agent.name}?</DialogTitle>
          <DialogDescription>The app will lose access to this agent. Run history stays available.</DialogDescription>
        </DialogHeader>
        {revoke.failure && (
          <DialogBody role="alert">
            {failureMessage(revoke.result) ?? "Couldn’t revoke this revision. Refresh and try again."}
          </DialogBody>
        )}
        <DialogFooter>
          <DialogClose disabled={revoke.pending}>Cancel</DialogClose>
          <Button
            variant="danger"
            loading={revoke.pending}
            onClick={() =>
              void revoke.submit({ revision: agent.revision }).then((exit) => {
                if (Exit.isFailure(exit)) return

                notify("Agent revoked")
                close()
              })}
          >
            Revoke agent
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
