/**
 * The application workers section while it loads.
 * @stability unstable
 * @since 0.0.1
 */
import { Skeleton } from "@envoyos/ui/skeleton"

/**
 * The grid of one worker row, shared by the loaded and loading sections so they line up.
 * @internal
 */
export const workerRow =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-t border-hairline px-3 py-2.5 text-xs @min-[620px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"

/**
 * The worker list while it loads, with the same rows as the loaded list.
 * @internal
 */
export function WorkerPoliciesSkeleton() {
  return (
    <section className="mx-3 mt-4 rounded-lg border border-hairline @min-[720px]:mx-[22px]">
      <h2 className="px-3 py-2 text-xs font-medium text-fg-muted">Application workers</h2>
      <Skeleton id="queue-workers" loading label="Loading workers">
        {["Application", "Workspace"].map((name) => (
          <div key={name} className={workerRow}>
            <span className="text-[13px] font-medium">{name}</span>
            <span>Active</span>
            <span>2 of 3 active</span>
            <span className="col-start-2 row-span-3 row-start-1 inline-flex h-6 items-center px-2 @min-[620px]:col-auto @min-[620px]:row-auto">
              Edit
            </span>
          </div>
        ))}
      </Skeleton>
    </section>
  )
}
