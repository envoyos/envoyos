/**
 * Native select example: the small, medium and large sizes.
 * @stability unstable
 * @since 0.0.1
 */
import { Field, FieldLabel } from "@envoyos/ui/field"
import { NativeSelect, NativeSelectOption } from "@envoyos/ui/native-select"

const SIZES = [
  { size: "sm", label: "Plan, small" },
  { size: "md", label: "Plan, medium" },
  { size: "lg", label: "Plan, large" }
] as const

/**
 * The small, medium and large sizes.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Sizes() {
  return (
    <div className="flex w-full max-w-[220px] flex-col gap-4">
      {SIZES.map(({ size, label }) => (
        <Field key={size}>
          <FieldLabel>{label}</FieldLabel>
          <NativeSelect size={size} defaultValue="pro">
            <NativeSelectOption value="free">Free</NativeSelectOption>
            <NativeSelectOption value="pro">Pro</NativeSelectOption>
            <NativeSelectOption value="team">Team</NativeSelectOption>
          </NativeSelect>
        </Field>
      ))}
    </div>
  )
}
