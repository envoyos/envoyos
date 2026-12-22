/**
 * Radio group example: off, on, disabled, and disabled while on.
 * @stability unstable
 * @since 0.0.1
 */
import { Label } from "@envoyos/ui/label"
import { Radio, RadioGroup } from "@envoyos/ui/radio-group"

/**
 * Off, on, disabled, and disabled while on.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function States() {
  return (
    <div className="grid grid-cols-2 gap-x-8 gap-y-4">
      <RadioGroup aria-label="Off">
        <Label>
          <Radio value="on" />
          Off
        </Label>
      </RadioGroup>
      <RadioGroup defaultValue="on" aria-label="On">
        <Label>
          <Radio value="on" />
          On
        </Label>
      </RadioGroup>
      <RadioGroup disabled aria-label="Disabled">
        <Label>
          <Radio value="on" />
          Disabled
        </Label>
      </RadioGroup>
      <RadioGroup disabled defaultValue="on" aria-label="Disabled and on">
        <Label>
          <Radio value="on" />
          Disabled and on
        </Label>
      </RadioGroup>
    </div>
  )
}
