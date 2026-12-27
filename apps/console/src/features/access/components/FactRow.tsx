/**
 * One read-only line of a record: what it is on the left and its value on the right.
 * @stability unstable
 * @since 0.0.1
 */
import type { ReactNode } from "react"

/**
 * A row for `SettingsList` that keeps its label whole and gives the value the rest of the line.
 * @internal
 */
export function FactRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-10 items-center justify-between gap-6 px-4 py-2 text-[13px]">
      <span className="shrink-0 font-medium text-fg">{label}</span>
      <div className="min-w-0 text-right text-fg-muted wrap-anywhere">{children}</div>
    </div>
  )
}
