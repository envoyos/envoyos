/**
 * The access pages' loading state. Route `pendingComponent`s are not code-split, so this module stays light.
 * @stability unstable
 * @since 0.0.1
 */
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { useParams } from "@tanstack/react-router"

import { useScreen } from "../../../hooks/useScreen.ts"
import { InspectorSkeleton, ListSkeleton } from "../../shell/components/PageSkeleton.tsx"
import type { Page } from "../../shell/model/pages.ts"

// Sessions and credentials show one card. The audit log is a plain list.
const cards: Partial<Record<Page, number>> = { guests: 3, shares: 3, devices: 3, sessions: 1, credentials: 1 }

function Cards({ count }: { count: number }) {
  const single = count === 1

  return (
    <div
      role="status"
      aria-label="Loading access"
      className="mx-auto grid max-w-[1040px] gap-4 px-3 pt-5 @min-[720px]:px-[22px]"
    >
      <div className="flex items-center justify-between">
        <SkeletonBox width="35%" height={32} />
        <SkeletonBox width={88} height={24} />
      </div>
      <SkeletonBox width={single ? 100 : 194} height={20} />
      <div className="grid divide-y divide-hairline rounded-xl border border-hairline">
        {Array.from({ length: count }, (_, index) => (
          <div className="flex items-center gap-3 p-4" key={index}>
            <SkeletonBox width={38} height={38} radius={10} />
            <div className="mr-auto grid gap-2">
              <SkeletonBox width={96} height={13} />
              <SkeletonBox width={72} height={11} />
            </div>
            <SkeletonBox width="40%" height={single ? 74 : 24} />
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * The list or detail skeleton, whichever the URL opens.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AccessSkeleton() {
  const { deviceId } = useParams({ strict: false })
  const count = cards[useScreen().view.page]

  if (deviceId) return <InspectorSkeleton fullPage />

  return count ? <Cards count={count} /> : <ListSkeleton />
}
