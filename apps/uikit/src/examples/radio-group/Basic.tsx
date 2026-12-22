/**
 * Radio group example: a density setting with one disabled option.
 * @stability unstable
 * @since 0.0.1
 */
import { Label } from "@envoyos/ui/label"
import { Radio, RadioGroup } from "@envoyos/ui/radio-group"

/**
 * A density setting with one disabled option.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Basic() {
  return (
    <RadioGroup defaultValue="comfortable" aria-label="Density">
      <Label>
        <Radio value="comfortable" />
        Comfortable
      </Label>
      <Label>
        <Radio value="compact" />
        Compact
      </Label>
      <Label>
        <Radio value="spacious" disabled />
        Spacious
      </Label>
    </RadioGroup>
  )
}
