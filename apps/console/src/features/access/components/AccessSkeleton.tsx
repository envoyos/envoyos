/**
 * Pending states of the access screens. Route `pendingComponent`s are not code-split, so this module draws boxes and
 * imports no screen.
 * @stability unstable
 * @since 0.0.1
 */
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { useParams } from "@tanstack/react-router"

import { PageColumn } from "../../../components/PageHeader.tsx"
import { InspectorSkeleton, ListSkeleton } from "../../shell/components/PageSkeleton.tsx"

/**
 * The signed-in devices page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SessionsSkeleton() {
  return (
    <PageColumn kind="form" role="status" aria-label="Loading sessions" className="grid gap-6 pb-16">
      {[1, 3].map((count) => (
        <SettingsList key={count} title={<SkeletonBox width={90} height={13} />}>
          {Array.from({ length: count }, (_, index) => (
            <SettingsRow
              key={index}
              icon={<SkeletonBox width={16} height={16} radius={5} />}
              title={<SkeletonBox width={120} height={13} />}
              hint={<SkeletonBox width={190} height={11} />}
            >
              <SkeletonBox width={72} height={28} radius={14} />
            </SettingsRow>
          ))}
        </SettingsList>
      ))}
    </PageColumn>
  )
}

/**
 * The list of every other access page, or one device's page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AccessSkeleton() {
  const { deviceId } = useParams({ strict: false })

  return deviceId ? <InspectorSkeleton fullPage /> : <ListSkeleton />
}
