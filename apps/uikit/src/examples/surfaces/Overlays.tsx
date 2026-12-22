/**
 * Control states example: the same controls inside a popover and a dialog.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Checkbox } from "@envoyos/ui/checkbox"
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@envoyos/ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { Label } from "@envoyos/ui/label"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@envoyos/ui/popover"
import { Switch } from "@envoyos/ui/switch"

function NoteControls({ surface }: { readonly surface: string }) {
  const [title, setTitle] = useState("Release notes")

  const empty = title.trim() === ""

  return (
    <div role="group" aria-label={surface} className="grid w-full min-w-0 gap-4">
      <Field invalid={empty}>
        <FieldLabel>Title</FieldLabel>
        <Input value={title} onValueChange={setTitle} />
        {empty ? <FieldError>Enter a title.</FieldError> : null}
      </Field>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Label>
          <Checkbox defaultChecked />
          Notify team
        </Label>
        <Label>
          <Switch size="sm" />
          Pin
        </Label>
      </div>
    </div>
  )
}

/**
 * The same controls inside a popover and a dialog.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Overlays() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <Popover>
        <PopoverTrigger>Open popover</PopoverTrigger>
        <PopoverContent className="w-80 p-4">
          <PopoverTitle className="mb-4">Edit note</PopoverTitle>
          <NoteControls surface="Popover" />
        </PopoverContent>
      </Popover>
      <Dialog>
        <DialogTrigger>Open dialog</DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit note</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <NoteControls surface="Dialog" />
          </DialogBody>
        </DialogContent>
      </Dialog>
    </div>
  )
}
