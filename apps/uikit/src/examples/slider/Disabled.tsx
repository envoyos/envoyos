/**
 * Slider example: a disabled slider set by an admin.
 * @stability unstable
 * @since 0.0.1
 */
import { Field, FieldDescription, FieldLabel } from "@envoyos/ui/field"
import { Slider } from "@envoyos/ui/slider"

/**
 * A disabled slider set by an admin.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Disabled() {
  return (
    <Field className="max-w-80" disabled>
      <FieldLabel>
        Video quality
        <span className="text-fg tabular-nums">40%</span>
      </FieldLabel>
      <Slider disabled defaultValue={40} />
      <FieldDescription>Set by your workspace admin.</FieldDescription>
    </Field>
  )
}
