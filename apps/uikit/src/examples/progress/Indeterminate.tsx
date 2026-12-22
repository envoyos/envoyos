/**
 * Progress example: indeterminate bars for work of unknown length.
 * @stability unstable
 * @since 0.0.1
 */
import { Progress } from "@envoyos/ui/progress"

/**
 * Indeterminate bars for work of unknown length.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Indeterminate() {
  return (
    <div className="flex w-full max-w-[400px] flex-col gap-6">
      <Progress value={null} label="Waiting for the server" />
      <Progress value={null} aria-label="Syncing" size="sm" tone="ink" />
    </div>
  )
}
