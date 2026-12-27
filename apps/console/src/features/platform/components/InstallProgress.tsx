/**
 * How far an install got, in the place of its Install button.
 * @stability unstable
 * @since 0.0.1
 */
import { Progress } from "@envoyos/ui/progress"

/**
 * A moving bar with the step the host reports. The host does not know how long a download takes, so the bar shows no
 * amount.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function InstallProgress({ name, message }: { name: string; message: string }) {
  return (
    <div role="status" className="grid w-full gap-1.5">
      <Progress size="sm" value={null} aria-label={"Installing " + name} />
      <span className="text-xs text-fg-muted">{message || "Starting"}</span>
    </div>
  )
}
