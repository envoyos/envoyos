/**
 * Sheet example: a project card that sheets from each edge edit for real.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Field, FieldDescription, FieldLabel } from "@envoyos/ui/field"
import { FolderIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger
} from "@envoyos/ui/sheet"
import { Textarea } from "@envoyos/ui/textarea"
import { toast } from "@envoyos/ui/toast"

interface Project {
  readonly name: string
  readonly description: string
}

const SIDES = [
  { side: "left", label: "Left" },
  { side: "right", label: "Right" },
  { side: "top", label: "Top" },
  { side: "bottom", label: "Bottom" }
] as const

const MAX_DESCRIPTION = 160

function EditProject({
  side,
  label,
  project,
  onSave
}: {
  readonly side: (typeof SIDES)[number]["side"]
  readonly label: string
  readonly project: Project
  readonly onSave: (project: Project) => void
}) {
  const [name, setName] = useState(project.name)
  const [description, setDescription] = useState(project.description)

  // Opening starts from the saved project, so a canceled edit never leaks into the next one.
  const sync = (open: boolean) => {
    if (!open) return

    setName(project.name)
    setDescription(project.description)
  }

  const save = () => {
    onSave({ name: name.trim(), description: description.trim() })
    toast.success("Project saved", { description: `${name.trim()} is up to date.` })
  }

  return (
    <Sheet side={side} onOpenChange={sync}>
      <SheetTrigger variant="outline">{label}</SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Edit project</SheetTitle>
          <SheetDescription>
            Rename it and change how it appears in the sidebar. Changes save when you press Save.
          </SheetDescription>
        </SheetHeader>
        <SheetBody className="flex flex-col gap-5 pt-1">
          <Field>
            <FieldLabel>Name</FieldLabel>
            <Input value={name} onValueChange={setName} />
          </Field>
          <Field>
            <FieldLabel>Description</FieldLabel>
            <Textarea value={description} onValueChange={setDescription} maxLength={MAX_DESCRIPTION} />
            <FieldDescription>{MAX_DESCRIPTION - description.length} characters left.</FieldDescription>
          </Field>
        </SheetBody>
        <SheetFooter>
          <SheetClose>Cancel</SheetClose>
          <SheetClose variant="primary" action={save} disabled={name.trim() === ""}>
            Save
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

/**
 * A project card that sheets from each edge edit for real.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Sides() {
  const [project, setProject] = useState<Project>({
    name: "Website",
    description: "Marketing site, docs and the changelog, with a staging copy for every pull request."
  })

  return (
    <div className="flex w-full max-w-[440px] flex-col items-center gap-4">
      <div className="flex w-full items-start gap-3 rounded-xl bg-bg p-4 shadow-hairline">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-field text-icon-strong">
          <FolderIcon aria-hidden="true" className="size-5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate font-medium">{project.name}</span>
          <span className="line-clamp-2 text-sm text-fg-muted">{project.description}</span>
        </div>
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        {SIDES.map((item) => (
          <EditProject key={item.side} side={item.side} label={item.label} project={project} onSave={setProject} />
        ))}
      </div>
    </div>
  )
}
