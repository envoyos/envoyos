/**
 * One time zone picker for every Console form.
 * @stability unstable
 * @since 0.0.1
 */
import { NativeSelect } from "@envoyos/ui/native-select"
import type { ComponentProps } from "react"

import { timeZones } from "../lib/timeZones.ts"

/**
 * A select over every time zone the browser knows. A saved value missing from the list, such as one an older form
 * accepted, stays listed so the owner sees it and can change it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TimeZoneSelect({ value, change, ...props }: Omit<ComponentProps<typeof NativeSelect>, "onChange"> & {
  value: string
  change: (zone: string) => void
}) {
  const zones = timeZones.includes(value) || !value ? timeZones : [value, ...timeZones]

  return (
    <NativeSelect {...props} value={value} onChange={(event) => change(event.currentTarget.value)}>
      {zones.map((zone) => <option key={zone}>{zone}</option>)}
    </NativeSelect>
  )
}
