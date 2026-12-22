/**
 * Radio group example: a summary schedule whose cards show their time on the right.
 * @stability unstable
 * @since 0.0.1
 */
import { RadioCard, RadioGroup } from "@envoyos/ui/radio-group"

/**
 * A summary schedule whose cards show their time on the right.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Trailing() {
  return (
    <RadioGroup defaultValue="daily" aria-label="Summary schedule" className="w-full max-w-96 gap-2">
      <RadioCard value="off" title="Off" trailing="Never" />
      <RadioCard value="daily" title="Daily" trailing="08:00" />
      <RadioCard
        value="twice"
        title="Twice a day"
        description="Morning and evening windows"
        trailing="08:00, 18:00"
      />
      <RadioCard
        value="custom"
        title="A custom schedule that follows each teammate across time zones"
        description="Long titles truncate; the description wraps onto as many lines as it needs to explain the choice."
        trailing="Custom"
      />
    </RadioGroup>
  )
}
