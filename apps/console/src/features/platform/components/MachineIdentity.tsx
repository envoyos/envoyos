/**
 * A machine's icon and the dialog that names it.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@envoyos/ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import {
  CloudIcon,
  CpuIcon,
  DatabaseIcon,
  HardDriveIcon,
  LaptopIcon,
  MonitorIcon,
  PencilIcon,
  ServerIcon
} from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { useState } from "react"

import { fieldError } from "../../../lib/fieldError.ts"
import { useMachineIdentities } from "../hooks/useMachineRows.ts"
import { type MachineIcon as IconName, machineIcon, machineIcons } from "../model/machine.ts"
import { MachineNameForm } from "../model/machineNameForm.ts"

const icons = {
  Server: ServerIcon,
  Desktop: MonitorIcon,
  Laptop: LaptopIcon,
  Cloud: CloudIcon,
  Compute: CpuIcon,
  Database: DatabaseIcon,
  Storage: HardDriveIcon
} satisfies Record<typeof IconName.Type, unknown>

/**
 * The icon the owner chose for a machine. Rows from the shared list views carry it as `icon`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MachineIcon({ row, size = 16 }: { row: { readonly icon?: unknown }; size?: number }) {
  const Icon = icons[machineIcon(row.icon)]

  return <Icon aria-hidden="true" size={size} />
}

/**
 * Edit a machine's display name and icon. They stay in this browser's preferences.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MachineIdentity({ machine, preview }: {
  machine: { readonly id: string; readonly name: string; readonly icon: typeof IconName.Type }
  preview: boolean
}) {
  const { rename } = useMachineIdentities(preview)
  const [open, setOpen] = useState(false)
  const form = useForm({
    defaultValues: { name: machine.name, icon: machine.icon },
    validators: { onChange: Schema.toStandardSchemaV1(MachineNameForm) },
    onSubmit: ({ value }) => {
      rename(machine.id, Schema.decodeSync(MachineNameForm)(value))
      setOpen(false)
    }
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) form.reset({ name: machine.name, icon: machine.icon })
        setOpen(next)
      }}
    >
      <DialogTrigger variant="ghost" size="sm" aria-label="Edit machine name and icon">
        <PencilIcon />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit machine</DialogTitle>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <DialogBody>
            <form.Field name="name">
              {(field) => {
                const error = fieldError(field.state.meta)

                return (
                  <Field invalid={!!error}>
                    <FieldLabel>Display name</FieldLabel>
                    <Input
                      value={field.state.value}
                      maxLength={80}
                      onBlur={field.handleBlur}
                      onChange={(event) => field.handleChange(event.currentTarget.value)}
                    />
                    {error && <FieldError role="alert">{error}</FieldError>}
                  </Field>
                )
              }}
            </form.Field>
            <form.Field name="icon">
              {(field) => (
                <fieldset className="mt-4">
                  <legend className="mb-2">Icon</legend>
                  <div className="flex flex-wrap gap-1">
                    {machineIcons.map((label) => {
                      const Icon = icons[label]

                      return (
                        <Button
                          key={label}
                          type="button"
                          variant={label === field.state.value ? "secondary" : "ghost"}
                          aria-pressed={field.state.value === label}
                          aria-label={label}
                          title={label}
                          className="size-9 px-0 aria-pressed:text-accent aria-pressed:ring-1 aria-pressed:ring-accent"
                          onClick={() => field.handleChange(label)}
                        >
                          <Icon />
                        </Button>
                      )
                    })}
                  </div>
                </fieldset>
              )}
            </form.Field>
          </DialogBody>
          <DialogFooter>
            <DialogClose size="md" variant="ghost">Cancel</DialogClose>
            <form.Subscribe selector={(state) => state.canSubmit}>
              {(canSubmit) => <Button type="submit" disabled={!canSubmit}>Save</Button>}
            </form.Subscribe>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
