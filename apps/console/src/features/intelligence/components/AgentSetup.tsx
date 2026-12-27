/**
 * A template populates an editable draft and never selects a tool.
 * @stability unstable
 * @since 0.0.1
 */
import type { AgentSummary } from "@envoyos/api/Agents"
import { AppMark, appName } from "@envoyos/react-host/AppLabel"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { ChevronRightIcon, PlusIcon } from "@envoyos/ui/icons"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize } from "../../../lib/humanize.ts"
import { bindingsAtom } from "../../connections/atoms/bindings.ts"
import { agentSetupAtom } from "../atoms/agents.ts"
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
  const bindings = useAtomValue(bindingsAtom)
  const refreshApps = useAtomRefresh(agentSetupAtom)
  const refreshModels = useAtomRefresh(profilesAtom)
  const refreshBindings = useAtomRefresh(bindingsAtom)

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
      <DialogContent className="sm:w-[520px]" showClose={!saving}>
        <DialogHeader>
          <DialogTitle className="wrap-anywhere">
            {current ? "Edit " + humanize(current.name) : "New agent"}
          </DialogTitle>
        </DialogHeader>
        {AsyncResult.isFailure(apps) || AsyncResult.isFailure(models) || AsyncResult.isFailure(bindings) ?
          (
            <DialogBody>
              <p role="alert">Couldn’t load what an agent needs.</p>
              <Button
                className="mt-3"
                size="sm"
                variant="secondary"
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
                label="App"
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
                    {app.templates.length > 0 && <h3 className="text-[13px] text-fg-muted">Start from</h3>}
                    {app.templates.map((item) => (
                      <button
                        type="button"
                        key={item.name}
                        className="focus-ring flex items-center gap-3 rounded-xl bg-field px-3 py-2.5 text-left hover:bg-hover"
                        onClick={() => setStart(item.name)}
                      >
                        <span className="grid min-w-0 flex-1 gap-0.5 wrap-anywhere">
                          <span className="font-medium">{humanize(item.name)}</span>
                          <span className="text-xs text-fg-muted">{item.description}</span>
                        </span>
                        <ChevronRightIcon size={16} className="text-fg-muted" />
                      </button>
                    ))}
                    <button
                      type="button"
                      className="focus-ring flex min-h-11 items-center gap-3 rounded-xl bg-field px-3 py-2.5 text-left hover:bg-hover"
                      onClick={() => setStart("")}
                    >
                      <span className="flex-1 font-medium">Your own idea</span>
                      <PlusIcon size={16} className="text-fg-muted" />
                    </button>
                  </div>
                ) :
                <p>None of your apps can run agents yet.</p>}
            </DialogBody>
          ) :
          !app || (start && !template) ?
          <DialogBody>This app is no longer here. Close this and start again.</DialogBody>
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
