/**
 * Add an AI task to an app that has no manifest to declare it.
 * @stability unstable
 * @since 0.0.1
 */
import type { Profile } from "@envoyos/protocol/ai/Profiles"
import { Button } from "@envoyos/ui/button"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { PlusIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { useForm } from "@tanstack/react-form"
import { Exit, Schema } from "effect"
import { useMemo, useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { assignRole } from "../atoms/profiles.ts"
import { assignment, fittingModels, newTaskForm } from "../model/appTasks.ts"
import { roleTitle } from "../model/roles.ts"
import { TaskModelSelect } from "./TaskModelSelect.tsx"

interface NewTaskProps {
  readonly app: string
  readonly taken: ReadonlySet<string>
  readonly models: ReadonlyArray<typeof Profile.Type>
}

/**
 * The button that adds a task, and its dialog.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function NewTask(props: NewTaskProps) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        <PlusIcon size={14} />Add a task
      </Button>
      {open && <NewTaskDialog {...props} close={() => setOpen(false)} />}
    </>
  )
}

function NewTaskDialog({ app, taken, models, close }: NewTaskProps & { close: () => void }) {
  const { notify } = useScreen()
  const assign = useWrite(assignRole(app + "/"))
  const schema = useMemo(() => newTaskForm(taken), [taken])
  const form = useForm({
    defaultValues: { role: "", model: "" },
    validators: { onSubmit: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) => {
      const model = models.find((item) => item.name === value.model)

      return assign.submit(assignment({ app, role: value.role, previous: undefined, model })).then((exit) => {
        if (Exit.isFailure(exit)) return

        notify(roleTitle(value.role, app) + " added")
        close()
      })
    }
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !assign.pending) close()
      }}
    >
      <DialogContent className="sm:w-[420px]" showClose={!assign.pending}>
        <DialogHeader>
          <DialogTitle>Add a task</DialogTitle>
        </DialogHeader>
        <form
          noValidate
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <DialogBody className="grid grid-cols-1 gap-4">
            <form.Field name="role">
              {(field) => (
                <Field invalid={!!fieldError(field.state.meta)}>
                  <FieldLabel>Task name</FieldLabel>
                  <Input
                    placeholder="The name the app uses, such as summarize"
                    value={field.state.value}
                    disabled={assign.pending}
                    onChange={(event) => field.handleChange(event.currentTarget.value)}
                  />
                  {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
                </Field>
              )}
            </form.Field>
            <form.Field name="model">
              {(field) => (
                <Field invalid={!!fieldError(field.state.meta)}>
                  <FieldLabel>Model</FieldLabel>
                  <TaskModelSelect
                    label="Model"
                    empty="Choose a model"
                    models={fittingModels(models, { app, role: form.state.values.role, declaration: undefined })}
                    value={models.find((item) => item.name === field.state.value)}
                    pending={assign.pending}
                    change={(model) => field.handleChange(model?.name ?? "")}
                  />
                  {fieldError(field.state.meta) && <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>}
                </Field>
              )}
            </form.Field>
            {assign.message() && <p role="alert" className="text-danger-fg">{assign.message()}</p>}
          </DialogBody>
          <DialogFooter>
            <DialogClose size="md" disabled={assign.pending}>Cancel</DialogClose>
            <Button type="submit" loading={assign.pending} disabled={assign.pending}>Add task</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
