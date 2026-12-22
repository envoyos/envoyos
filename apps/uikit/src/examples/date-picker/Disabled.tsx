/**
 * Date picker example: a disabled date picker that still shows its date.
 * @stability unstable
 * @since 0.0.1
 */
import { DatePicker, DatePickerContent, DatePickerInput, DatePickerTrigger } from "@envoyos/ui/date-picker"

/**
 * A disabled date picker that still shows its date.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Disabled() {
  return (
    <DatePicker disabled defaultValue="2026-12-18">
      <DatePickerInput aria-label="Due on" placeholder="Due date" />
      <DatePickerTrigger />
      <DatePickerContent />
    </DatePicker>
  )
}
