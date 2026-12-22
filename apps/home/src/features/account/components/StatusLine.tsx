/**
 * The account panel's status line.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Status } from "../hooks/useCeremony.ts"

/**
 * The latest outcome, announced politely. A failure sets `data-error`, which the panel styles.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function StatusLine({ status }: { readonly status: Status }) {
  return <p id="status" role="status" data-error={status.error ? "true" : undefined}>{status.text}</p>
}
