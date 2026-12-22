/**
 * Textarea example: a bio with a character count that turns into an error past the limit.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/ui/field"
import { TextMorph } from "@envoyos/ui/text-morph"
import { Textarea } from "@envoyos/ui/textarea"

const LIMIT = 160

/**
 * A bio with a character count that turns into an error past the limit.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Bio() {
  const [bio, setBio] = useState("Design engineer. Building calm interfaces and the tools behind them.")

  const left = LIMIT - bio.length

  return (
    <Field className="max-w-96" invalid={left < 0}>
      <FieldLabel>
        Bio
        <TextMorph className="text-[13px] font-normal text-fg-subtle tabular-nums">
          {left < 0 ? `${-left} over` : `${left} left`}
        </TextMorph>
      </FieldLabel>
      <Textarea value={bio} onValueChange={setBio} placeholder="Tell people a little about yourself" />
      {left < 0 ?
        <FieldError>Keep it to {LIMIT} characters</FieldError> :
        <FieldDescription>Shown on your public profile.</FieldDescription>}
    </Field>
  )
}
