/**
 * Dialog example: a dialog that holds a small form, and submitting it saves and closes.
 * @stability unstable
 * @since 0.0.1
 */
import { type FormEvent, useState } from "react"

import { Button } from "@envoyos/ui/button"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@envoyos/ui/dialog"
import { Field, FieldDescription, FieldLabel } from "@envoyos/ui/field"
import { FolderIcon, PencilIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { NativeSelect, NativeSelectOption } from "@envoyos/ui/native-select"
import { toast } from "@envoyos/ui/toast"

const VISIBILITY = ["Private", "Team", "Public"]

/**
 * A dialog that holds a small form, and submitting it saves and closes.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Form() {
  const [open, setOpen] = useState(false)
  const [project, setProject] = useState({ name: "Website", visibility: "Team" })
  const [name, setName] = useState(project.name)
  const [visibility, setVisibility] = useState(project.visibility)

  // Opening starts from the saved values, so a canceled edit never leaks into the next one.
  const changeOpen = (next: boolean) => {
    setOpen(next)

    if (next) {
      setName(project.name)
      setVisibility(project.visibility)
    }
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const saved = { name: name.trim(), visibility }
    setProject(saved)
    setOpen(false)
    toast.success("Project saved", { description: `${saved.name} is up to date.` })
  }

  return (
    <div className="flex w-full max-w-[400px] items-center gap-3 rounded-xl bg-bg p-4 shadow-hairline">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-field text-icon-strong">
        <FolderIcon aria-hidden="true" className="size-5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium">{project.name}</span>
        <span className="text-sm text-fg-muted">{project.visibility}</span>
      </div>
      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogTrigger variant="outline">
          <PencilIcon aria-hidden="true" />
          Edit
        </DialogTrigger>
        <DialogContent>
          <form onSubmit={submit} className="flex min-h-0 flex-col">
            <DialogHeader>
              <DialogTitle>Edit project</DialogTitle>
              <DialogDescription>Changes apply to everyone on the project.</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-4">
              <Field>
                <FieldLabel>Name</FieldLabel>
                <Input value={name} onValueChange={setName} required autoComplete="off" />
              </Field>
              <Field>
                <FieldLabel>Visibility</FieldLabel>
                <NativeSelect value={visibility} onChange={(event) => setVisibility(event.currentTarget.value)}>
                  {VISIBILITY.map((item) => <NativeSelectOption key={item} value={item}>{item}</NativeSelectOption>)}
                </NativeSelect>
                <FieldDescription>Public projects can be viewed by anyone with the link.</FieldDescription>
              </Field>
            </DialogBody>
            <DialogFooter>
              <DialogClose type="button">Cancel</DialogClose>
              <Button type="submit" size="lg" block disabled={name.trim() === ""}>
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
