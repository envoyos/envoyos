import { Skeleton } from "@envoyos/ui/skeleton"
import type { ReactNode } from "react"

import { useScreen } from "../hooks/useScreen.ts"
import type { Entry } from "../lib/records.ts"
import { ScreenContext } from "../providers/ScreenContext.tsx"

/**
 * Measure a list screen in place. Only the inert layout sees the sample rows.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ScreenSkeleton({ rows, children }: { rows: ReadonlyArray<Entry>; children: ReactNode }) {
  const screen = useScreen()
  return (
    <ScreenContext value={{ ...screen, pending: true, selected: undefined, rows }}>
      <Skeleton loading label={"Loading " + screen.name}>{children}</Skeleton>
    </ScreenContext>
  )
}
