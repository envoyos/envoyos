/**
 * Select example: long option labels that truncate in the trigger.
 * @stability unstable
 * @since 0.0.1
 */
import { Select, SelectContent, SelectItem, SelectTrigger } from "@envoyos/ui/select"

const OPTIONS = [
  "Comments on tasks I created in the last week",
  "Updates from every project I belong to, including archived ones",
  "Everything"
] as const

/**
 * Long option labels that truncate in the trigger.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function LongOptions() {
  return (
    <Select defaultValue="Updates from every project I belong to, including archived ones">
      <SelectTrigger aria-label="Show activity" className="w-64" />
      <SelectContent>
        {OPTIONS.map((option) => (
          <SelectItem key={option} value={option} label={option}>
            {option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
