/**
 * Dates that name a calendar day and no time zone, such as "2026-12-19".
 * @stability unstable
 * @since 0.0.1
 */
import { makeFormat } from "@envoyos/ui/format"
import { useFormat } from "@envoyos/ui/format-provider"
import { useMemo } from "react"

/**
 * The owner's format in UTC. With `noonOf` it shows the same day in every time zone.
 * @internal
 */
export function useDayFormat() {
  const { settings } = useFormat()

  return useMemo(() => makeFormat({ ...settings, timeZone: "UTC" }), [settings])
}

/** @internal */
export const noonOf = (key: string) => Date.parse(key + "T12:00:00Z")
