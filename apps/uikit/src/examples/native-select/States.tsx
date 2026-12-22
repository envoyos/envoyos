/**
 * Native select example: invalid, disabled, narrow and grouped selects.
 * @stability unstable
 * @since 0.0.1
 */
import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/ui/field"
import { NativeSelect, NativeSelectGroup, NativeSelectOption } from "@envoyos/ui/native-select"

const PLANS = [
  { value: "", label: "Choose a plan" },
  { value: "free", label: "Free" },
  { value: "pro", label: "Pro" },
  { value: "team", label: "Team, billed per seat with annual invoicing" }
] as const

/**
 * Invalid, disabled, narrow and grouped selects.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function States() {
  return (
    <div className="grid w-full max-w-[640px] grid-cols-1 gap-5 sm:grid-cols-2">
      <Field invalid>
        <FieldLabel>Plan</FieldLabel>
        <NativeSelect defaultValue="">
          {PLANS.map((plan) => (
            <NativeSelectOption key={plan.value} value={plan.value}>{plan.label}</NativeSelectOption>
          ))}
        </NativeSelect>
        <FieldError>Choose a plan to continue.</FieldError>
      </Field>
      <Field disabled>
        <FieldLabel>Workspace</FieldLabel>
        <NativeSelect defaultValue="acme">
          <NativeSelectOption value="acme">Acme Inc.</NativeSelectOption>
        </NativeSelect>
        <FieldDescription>Managed by your administrator.</FieldDescription>
      </Field>
      <Field className="max-w-[200px]">
        <FieldLabel>Narrow</FieldLabel>
        <NativeSelect defaultValue="team">
          {PLANS.map((plan) => (
            <NativeSelectOption key={plan.value} value={plan.value}>{plan.label}</NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <Field>
        <FieldLabel>Meeting time</FieldLabel>
        <NativeSelect defaultValue="08">
          <NativeSelectGroup label="Morning">
            <NativeSelectOption value="07">07:00</NativeSelectOption>
            <NativeSelectOption value="08">08:00</NativeSelectOption>
          </NativeSelectGroup>
          <NativeSelectGroup label="Evening">
            <NativeSelectOption value="18">18:00</NativeSelectOption>
            <NativeSelectOption value="21">21:00</NativeSelectOption>
          </NativeSelectGroup>
        </NativeSelect>
      </Field>
    </div>
  )
}
