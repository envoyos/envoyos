/**
 * Input group example: a number with its unit after it, that keeps only digits.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Field, FieldDescription, FieldLabel } from "@envoyos/ui/field"
import { InputAddon, InputGroup, InputGroupInput } from "@envoyos/ui/input"

/**
 * A number with its unit after it, that keeps only digits.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Suffix() {
  const [rateLimit, setRateLimit] = useState("")

  return (
    <Field className="max-w-96">
      <FieldLabel>Rate limit</FieldLabel>
      <InputGroup>
        {/* Digits only: anything else typed or pasted is dropped as it arrives. */}
        <InputGroupInput
          placeholder="120"
          inputMode="numeric"
          value={rateLimit}
          onChange={(event) => setRateLimit(event.target.value.replace(/\D/g, ""))}
        />
        <InputAddon>requests a minute</InputAddon>
      </InputGroup>
      <FieldDescription>Requests over the limit get a 429 and a retry time.</FieldDescription>
    </Field>
  )
}
