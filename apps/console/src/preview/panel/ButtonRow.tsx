/**
 * A wrapping row of panel buttons, for the actions that apply to one picked record.
 * @stability unstable
 * @since 0.0.1
 */
import type { ReactNode } from "react"

/**
 * The buttons of one record, side by side, wrapping on a narrow drawer.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ButtonRow({ children }: { readonly children: ReactNode }) {
  return <div className="flex flex-wrap gap-2">{children}</div>
}
