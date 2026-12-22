/**
 * Meter example: meters that change color as the reading nears the top of its range.
 * @stability unstable
 * @since 0.0.1
 */
import { Meter } from "@envoyos/ui/meter"

const PERCENT = { style: "percent", maximumFractionDigits: 0 } as const

/**
 * Meters that change color as the reading nears the top of its range.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Thresholds() {
  return (
    <div className="flex w-full max-w-[400px] flex-col gap-6">
      <Meter value={24} max={100} label="Tasks completed" />
      <Meter value={81} max={100} label="API requests" />
      <Meter value={0.96} max={1} format={PERCENT} label="Disk space" />
      <Meter value={0} max={40} label="Seats in use" />
    </div>
  )
}
