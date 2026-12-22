/**
 * Input example: a display name with a live character count that turns into an error past the limit.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { TextMorph } from "@envoyos/ui/text-morph"

const LIMIT = 32

/**
 * A display name with a live character count that turns into an error past the limit.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function CharacterLimit() {
  const [name, setName] = useState("Mira Okafor")

  const tooLong = name.length > LIMIT

  return (
    <Field invalid={tooLong} className="max-w-80">
      <FieldLabel>
        Display name
        <TextMorph className="text-[13px] font-normal text-fg-subtle tabular-nums">
          {`${name.length}/${LIMIT}`}
        </TextMorph>
      </FieldLabel>
      <Input value={name} onValueChange={(value) => setName(value)} placeholder="Mira Okafor" autoComplete="name" />
      {tooLong ?
        <FieldError>Keep it to {LIMIT} characters</FieldError> :
        <FieldDescription>Shown on your profile and in comments.</FieldDescription>}
    </Field>
  )
}
