/**
 * Checkbox example: labeled checkboxes, one of which must be checked before the button works.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import { CheckIcon } from "@envoyos/ui/icons"
import { Label } from "@envoyos/ui/label"
import { TextMorph } from "@envoyos/ui/text-morph"

/**
 * Labeled checkboxes, one of which must be checked before the button works.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function WithLabel() {
  const [accepted, setAccepted] = useState(false)
  const [created, setCreated] = useState(false)

  const accept = (checked: boolean | "indeterminate") => {
    setAccepted(checked === true)
    setCreated(false)
  }

  return (
    <div className="flex w-full max-w-80 flex-col gap-4">
      <Label>
        <Checkbox checked={accepted} onCheckedChange={accept} />
        Accept the terms of service
      </Label>
      <Label>
        <Checkbox defaultChecked />
        Send me a weekly summary
      </Label>
      <Label className="items-start leading-snug">
        <Checkbox className="mt-px" />
        Keep me signed in on this device for 30 days, and ask me to confirm again before any change to billing or
        security settings
      </Label>
      <Label>
        <Checkbox disabled />
        Enable beta features (coming soon)
      </Label>
      <Button disabled={!accepted} onClick={() => setCreated(true)} className="mt-1 self-start">
        {created ? <CheckIcon aria-hidden="true" /> : null}
        <TextMorph>{created ? "Account created" : "Create account"}</TextMorph>
      </Button>
    </div>
  )
}
