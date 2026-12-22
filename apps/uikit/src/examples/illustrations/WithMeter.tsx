/**
 * Illustrations example: a small drawing beside a reading that explains it.
 * @stability unstable
 * @since 0.0.1
 */
import { IllustrationQuota } from "@envoyos/ui/illustrations/lifecycle"
import { Meter } from "@envoyos/ui/meter"

/**
 * A small drawing beside a reading that explains it.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function WithMeter() {
  return (
    <div className="grid w-full max-w-[388px] gap-4 rounded-xl border border-hairline p-5">
      <div className="flex items-center gap-4">
        <IllustrationQuota className="size-16" />
        <div>
          <h3 className="text-[15px] font-medium">Quota</h3>
          <p className="mt-1 text-[13px] text-fg-muted">Review storage usage to free up space.</p>
        </div>
      </div>
      <Meter label="Storage used" value={82} />
    </div>
  )
}
