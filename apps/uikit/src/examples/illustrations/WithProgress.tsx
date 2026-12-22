/**
 * Illustrations example: a small drawing beside a task that is still running.
 * @stability unstable
 * @since 0.0.1
 */
import { IllustrationSync } from "@envoyos/ui/illustrations/lifecycle"
import { Progress } from "@envoyos/ui/progress"

/**
 * A small drawing beside a task that is still running.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function WithProgress() {
  return (
    <div className="grid w-full max-w-[388px] gap-4 rounded-xl border border-hairline p-5">
      <div className="flex items-center gap-4">
        <IllustrationSync className="size-16" />
        <div>
          <h3 className="text-[15px] font-medium">Sync</h3>
          <p className="mt-1 text-[13px] text-fg-muted">Changes from your other devices are being applied.</p>
        </div>
      </div>
      <Progress label="Syncing files" value={64} showValue />
    </div>
  )
}
