/**
 * Control states example: the same controls on the page and on a card.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Button } from "@envoyos/ui/button"
import { Card } from "@envoyos/ui/card"
import { Checkbox } from "@envoyos/ui/checkbox"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { Label } from "@envoyos/ui/label"
import { Switch } from "@envoyos/ui/switch"

const DEFAULT_TITLE = "Release notes"

function NoteControls({ surface }: { readonly surface: string }) {
  const [title, setTitle] = useState(DEFAULT_TITLE)
  const [previewing, setPreviewing] = useState(false)

  const empty = title.trim() === ""

  const togglePreview = () => setPreviewing(!previewing)

  const reset = () => setTitle(DEFAULT_TITLE)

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
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" aria-pressed={previewing} onClick={togglePreview}>
          Preview
        </Button>
        <Button variant="ghost" disabled={title === DEFAULT_TITLE} onClick={reset}>
          Reset
        </Button>
      </div>
      {previewing ? <p className="text-[13px] wrap-anywhere text-fg-muted">{title || "Untitled"}</p> : null}
    </div>
  )
}

/**
 * The same controls on the page and on a card.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function PageAndCard() {
  return (
    <div className="grid w-full items-center gap-5 sm:grid-cols-2">
      <div className="p-4">
        <NoteControls surface="Page" />
      </div>
      <Card className="p-4">
        <NoteControls surface="Card" />
      </Card>
    </div>
  )
}
