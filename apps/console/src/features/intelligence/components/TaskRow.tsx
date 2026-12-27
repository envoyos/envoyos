/**
 * One app task and the model that does it.
 * @stability unstable
 * @since 0.0.1
 */
import type { Budget } from "@envoyos/protocol/ai/Budgets"
import type { Profile } from "@envoyos/protocol/ai/Profiles"
import { IconButton } from "@envoyos/ui/icon-button"
import { SlidersHorizontalIcon } from "@envoyos/ui/icons"
import { SettingsRow } from "@envoyos/ui/settings-list"
import { Exit } from "effect"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { assignRole } from "../atoms/profiles.ts"
import { type AppTask, assignment, fittingModels } from "../model/appTasks.ts"
import { roleTitle } from "../model/roles.ts"
import { TaskModelSelect } from "./TaskModelSelect.tsx"
import { TaskOptions } from "./TaskOptions.tsx"

/**
 * A row whose menu gives the task a model, which saves at once, and a button that opens its backup model, limits and
 * test.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TaskRow({ task, models, budgets }: {
  task: AppTask
  models: ReadonlyArray<typeof Profile.Type>
  /** `undefined` while they load or when they failed to. */
  budgets: ReadonlyArray<typeof Budget.Type> | undefined
}) {
  const { notify } = useScreen()
  const assign = useWrite(assignRole(task.app + "/" + task.role))
  const [open, setOpen] = useState(false)

  const { app, role, model } = task
  const title = task.declaration?.title ?? roleTitle(role, app)
  const options = fittingModels(models, task)
  const fits = !model || options.includes(model)
  const failure = assign.message({ Conflict: "Someone else changed this. Look again, then choose." })

  function save(next: typeof Profile.Type | undefined, backup?: typeof Profile.Type) {
    void assign.submit(assignment({ app, role, previous: model?.name, model: next, backup })).then((exit) => {
      if (Exit.isSuccess(exit)) notify(next ? title + " saved" : title + " is off")
    })
  }

  const hint = failure
    ? <span role="alert" className="text-danger-fg">{failure}</span>
    : !fits
    ? (
      <span className="text-warning-fg">
        {model.enabled ? "This model can’t do this task. Choose another." : "This model is off. Choose another."}
      </span>
    )
    : !options.length
    ? "None of your models can do this yet."
    : undefined

  return (
    <div data-task={role}>
      <SettingsRow title={title} hint={hint}>
        <TaskModelSelect
          className="w-72"
          label={title + " model"}
          empty="Off"
          models={options}
          value={model}
          pending={assign.pending}
          change={(next) => save(next, next && options.find((item) => item.name === task.backup && item !== next))}
        />
        <IconButton
          aria-label={title + " options"}
          aria-expanded={open}
          disabled={!model}
          onClick={() => setOpen(!open)}
        >
          <SlidersHorizontalIcon size={16} />
        </IconButton>
      </SettingsRow>
      {open && model && (
        <TaskOptions
          task={task}
          title={title}
          model={model}
          options={options}
          budgets={budgets}
          pending={assign.pending}
          changeBackup={(backup) => save(model, backup)}
        />
      )}
    </div>
  )
}
