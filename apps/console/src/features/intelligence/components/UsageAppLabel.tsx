/**
 * A usage row named by its app links to the app.
 * @stability unstable
 * @since 0.0.1
 */
import type { ReactNode } from "react"

import { AppLink } from "../../../components/RecordLinks.tsx"
import { type DisplayRecord, title } from "../../../lib/displayRecord.ts"

/**
 * The row's app as a link, when the row is named by its app.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function UsageAppLabel({ row, fallback }: { row: DisplayRecord; fallback: ReactNode }) {
  return row.app === title(row) ? <AppLink app={title(row)} /> : fallback
}
