/**
 * One time zone picker for every Console form.
 * @stability unstable
 * @since 0.0.1
 */
import {
  Select,
  SelectContent,
  SelectEmpty,
  SelectItem,
  SelectSearch,
  SelectTrigger,
  type SelectTriggerProps
} from "@envoyos/ui/select"

import { timeZones } from "../lib/timeZones.ts"

const zoneName = (zone: string) => zone.replaceAll("_", " ")

/**
 * A searchable list of every time zone the browser knows. A saved value missing from the list, such as one an older
 * form accepted, stays listed so the owner sees it and can change it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TimeZoneSelect({ value, change, disabled = false, ...props }: Omit<SelectTriggerProps, "children"> & {
  value: string
  change: (zone: string) => void
}) {
  const zones = timeZones.includes(value) || !value ? timeZones : [value, ...timeZones]

  return (
    <Select<string>
      disabled={disabled}
      value={value || null}
      onValueChange={(zone) => {
        if (zone) change(zone)
      }}
    >
      <SelectTrigger aria-label="Time zone" {...props}>
        <span className="min-w-0 flex-1 truncate">{value ? zoneName(value) : "Choose a time zone"}</span>
      </SelectTrigger>
      <SelectContent className="min-w-60">
        <SelectSearch placeholder="Search time zones" />
        <SelectEmpty>No time zone matches</SelectEmpty>
        {zones.map((zone) => <SelectItem key={zone} value={zone}>{zoneName(zone)}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}
