/**
 * The owner's clock choice. Console reads the same preference from its launch bootstrap.
 * @stability unstable
 * @since 0.0.1
 */
import { usePreference } from "@envoyos/react/Access"
import type { HourCycle } from "@envoyos/ui/format"

/** @internal */
export function useHourCycle() {
  const [value, change] = usePreference("time.hourCycle", "h23")
  const hourCycle: HourCycle = value === "h12" ? "h12" : "h23"

  return [hourCycle, change] as const
}
