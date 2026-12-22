/**
 * Native select example: a plan picker in a field, whose description follows the choice.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Field, FieldDescription, FieldLabel } from "@envoyos/ui/field"
import { NativeSelect, NativeSelectOption } from "@envoyos/ui/native-select"
import { TextMorph } from "@envoyos/ui/text-morph"

const DETAILS: Record<string, string> = {
  "": "You can change plans at any time.",
  free: "Free for up to 3 projects and 2 teammates.",
  pro: "$12 a month for unlimited projects.",
  team: "$12 per seat a month, invoiced once a year."
}

/**
 * A plan picker in a field, whose description follows the choice.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function InField() {
  const [plan, setPlan] = useState("")

  return (
    <Field className="max-w-[320px]">
      <FieldLabel>Plan</FieldLabel>
      <NativeSelect name="plan" value={plan} onChange={(event) => setPlan(event.target.value)}>
        <NativeSelectOption value="">Choose a plan</NativeSelectOption>
        <NativeSelectOption value="free">Free</NativeSelectOption>
        <NativeSelectOption value="pro">Pro</NativeSelectOption>
        <NativeSelectOption value="team">Team, billed per seat with annual invoicing</NativeSelectOption>
      </NativeSelect>
      <FieldDescription>
        <TextMorph>{DETAILS[plan] ?? ""}</TextMorph>
      </FieldDescription>
    </Field>
  )
}
