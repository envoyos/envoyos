/**
 * Formats every time below it on the owner's chosen clock, so a change in Personalization applies at once. Every
 * signed-in page and the signed-out desktop render in it, through `Session`.
 * @stability unstable
 * @since 0.0.1
 */
import { FormatProvider } from "@envoyos/ui/format-provider"
import type { ReactNode } from "react"

import { useHourCycle } from "../hooks/useHourCycle.ts"

/** @internal */
export function ClockFormat({ children }: { children: ReactNode }) {
  const [hourCycle] = useHourCycle()

  return <FormatProvider settings={{ hourCycle }}>{children}</FormatProvider>
}
