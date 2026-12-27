/**
 * The facts about a record that most visits do not need, such as its ID.
 * @stability unstable
 * @since 0.0.1
 */
import { Disclosure } from "@envoyos/ui/collapsible"
import type { ReactNode } from "react"

/**
 * A closed "Details" section of names and values. Rows without a value are left out.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RecordDetails({ rows }: { rows: ReadonlyArray<readonly [label: string, value: ReactNode]> }) {
  return (
    <Disclosure label="Details" className="px-1">
      <dl className="grid gap-2 text-[13px]">
        {rows.filter(([, value]) => value !== undefined && value !== null && value !== "").map(([label, value]) => (
          <div key={label} className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3">
            <dt className="text-fg-muted">{label}</dt>
            <dd className="min-w-0 wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
    </Disclosure>
  )
}
