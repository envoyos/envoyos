/**
 * Sparkline example: a sparkline in a chart color, and one with no readings.
 * @stability unstable
 * @since 0.0.1
 */
import { Sparkline } from "@envoyos/ui/sparkline"

const SIGNUPS = [3, 5, 4, 8, 9, 12]

/**
 * A sparkline in a chart color, and one with no readings.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function ColorAndEmpty() {
  return (
    <div className="flex w-full max-w-md flex-col gap-4">
      <Sparkline values={SIGNUPS} color="sky" label="Signups, last 6 months" />
      <Sparkline values={[]} />
    </div>
  )
}
